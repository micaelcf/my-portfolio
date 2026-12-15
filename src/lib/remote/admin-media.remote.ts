import { error } from '@sveltejs/kit';
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import * as v from 'valibot';
import { command, query } from '$app/server';
import type { DocByKind, EntryKind } from '#lib/content/docs.ts';
import { LOCALES, type Locale } from '#lib/i18n/locale.ts';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset, mediaBlob, resumeFile } from '#lib/server/db/schema.ts';
import { resumeStaleness } from '#lib/server/media/resume.ts';
import { localizedPages, revalidate } from '#lib/server/revalidate.ts';

export type MediaListItem = {
	assetId: string;
	kind: 'image' | 'pdf'; // 'og' assets are never listed
	originalName: string;
	width: number | null;
	height: number | null;
	thumbSrc: string | null; // `/media/<hash>.webp` of the smallest WebP variant; null for pdf
	createdAt: string; // ISO 8601
};

export type DeleteMediaResult = { ok: true } | { ok: false; usedBy: string[] };

export type ResumeSlot = {
	hash: string;
	originalName: string;
	uploadedAt: string; // ISO 8601
	stale: boolean;
};

const assetId = v.pipe(v.string(), v.uuid());
const locale = v.picklist(LOCALES);

/**
 * Pages whose résumé links depend on which locales have a PDF (`HomeVM.resumeLocales`), in both
 * locales and with their `__data.json` twins (client navigation reads those, F-02).
 */
const RESUME_LINK_PATHS = localizedPages(['/', '/resume']);

const KIND_LABEL: Record<EntryKind, string> = {
	project: 'project',
	experience: 'experience',
	education: 'education',
	certification: 'certification',
	skill_group: 'skill group',
	testimonial: 'testimonial',
	profile: 'profile'
};

/** The name the owner knows an entry by, in English (the backoffice language). */
function entryName(doc: DocByKind[EntryKind]): string {
	if ('slug' in doc) return doc.title.en || doc.slug;
	if ('company' in doc) return doc.company;
	if ('institution' in doc) return doc.institution;
	if ('issuer' in doc) return doc.name.en || doc.issuer;
	if ('skills' in doc) return doc.name.en;
	if ('quote' in doc) return doc.author;
	return doc.name;
}

/** Newest first. Images carry their smallest WebP variant as a thumbnail. */
export const listMedia = query(
	v.object({ kind: v.optional(v.picklist(['image', 'pdf'])) }),
	async ({ kind }) => {
		requireOwner();
		const assets = await db
			.select({
				assetId: mediaAsset.id,
				kind: mediaAsset.kind,
				originalName: mediaAsset.originalName,
				width: mediaAsset.width,
				height: mediaAsset.height,
				createdAt: mediaAsset.createdAt
			})
			.from(mediaAsset)
			.where(kind ? eq(mediaAsset.kind, kind) : ne(mediaAsset.kind, 'og'))
			.orderBy(desc(mediaAsset.createdAt), desc(mediaAsset.id));

		const imageIds = assets.flatMap((a) => (a.kind === 'image' ? [a.assetId] : []));
		const thumbs = new Map<string, string>();
		if (imageIds.length > 0) {
			const webps = await db
				.select({ assetId: mediaBlob.assetId, hash: mediaBlob.hash, width: mediaBlob.width })
				.from(mediaBlob)
				.where(and(inArray(mediaBlob.assetId, imageIds), eq(mediaBlob.format, 'webp')))
				.orderBy(mediaBlob.width);
			for (const blob of webps) {
				if (!thumbs.has(blob.assetId)) thumbs.set(blob.assetId, `/media/${blob.hash}.webp`);
			}
		}

		return assets.flatMap((a): MediaListItem[] =>
			a.kind === 'og'
				? []
				: [
						{
							assetId: a.assetId,
							kind: a.kind,
							originalName: a.originalName,
							width: a.width,
							height: a.height,
							thumbSrc: thumbs.get(a.assetId) ?? null,
							createdAt: a.createdAt.toISOString()
						}
					]
		);
	}
);

/**
 * Hard delete (blobs cascade). Refused while anything points at the asset: a `MediaRef` or a
 * `/media/<hash>` link in any entry's draft or published snapshot, an entry's OG images, or a
 * résumé slot. `usedBy` names each user so the owner knows where to remove it first.
 */
export const deleteMedia = command(assetId, (id): Promise<DeleteMediaResult> => {
	requireOwner();
	return db.transaction(async (tx): Promise<DeleteMediaResult> => {
		const [asset] = await tx
			.select({ id: mediaAsset.id })
			.from(mediaAsset)
			.where(eq(mediaAsset.id, id))
			.for('update');
		if (!asset) error(404, 'Media not found');

		const hashes = await tx
			.select({ hash: mediaBlob.hash })
			.from(mediaBlob)
			.where(eq(mediaBlob.assetId, id));
		const needles = [id, ...hashes.map((b) => b.hash)].map((n) => `%${n}%`);
		const mentions = (
			column: typeof entry.draft | typeof entry.published | typeof entry.ogAssets
		) => needles.map((needle) => sql`${column}::text like ${needle}`);

		const [entries, resumes] = await Promise.all([
			tx
				.select({ kind: entry.kind, draft: entry.draft, published: entry.published })
				.from(entry)
				.where(
					or(...mentions(entry.draft), ...mentions(entry.published), ...mentions(entry.ogAssets))
				)
				.orderBy(entry.kind, entry.position),
			tx.select({ locale: resumeFile.locale }).from(resumeFile).where(eq(resumeFile.assetId, id))
		]);

		const usedBy = [
			...entries.map(
				(e) => `${KIND_LABEL[e.kind]} “${entryName(e.published ?? e.draft) || 'Untitled'}”`
			),
			...resumes.map((r) => `the ${r.locale === 'en' ? 'EN' : 'pt-BR'} résumé`)
		];
		if (usedBy.length > 0) return { ok: false, usedBy };

		await tx.delete(mediaAsset).where(eq(mediaAsset.id, id));
		return { ok: true };
	});
});

/** The current PDF per locale, with the staleness warning from `resumeStaleness`. */
export const getResumes = query(async (): Promise<Record<Locale, ResumeSlot | null>> => {
	requireOwner();
	const [rows, stale] = await Promise.all([
		db
			.select({
				locale: resumeFile.locale,
				hash: mediaBlob.hash,
				originalName: mediaAsset.originalName,
				uploadedAt: resumeFile.uploadedAt
			})
			.from(resumeFile)
			.innerJoin(mediaAsset, eq(mediaAsset.id, resumeFile.assetId))
			.innerJoin(
				mediaBlob,
				and(eq(mediaBlob.assetId, resumeFile.assetId), eq(mediaBlob.format, 'pdf'))
			),
		resumeStaleness()
	]);
	const slot = (l: Locale): ResumeSlot | null => {
		const row = rows.find((r) => r.locale === l);
		return row
			? {
					hash: row.hash,
					originalName: row.originalName,
					uploadedAt: row.uploadedAt.toISOString(),
					stale: stale[l]
				}
			: null;
	};
	return { en: slot('en'), 'pt-BR': slot('pt-BR') };
});

/**
 * Points the locale's résumé at an uploaded PDF (`POST /api/admin/media` first). The previous
 * asset stays in the library. `/resume.pdf` is not ISR, so only the pages that list the
 * available résumé locales are revalidated; `failed` lists the paths that did not refresh.
 */
export const setResume = command(
	v.object({ locale, assetId }),
	async ({ locale: l, assetId: id }): Promise<{ failed: string[] }> => {
		requireOwner();
		const [asset] = await db
			.select({ kind: mediaAsset.kind })
			.from(mediaAsset)
			.where(eq(mediaAsset.id, id));
		if (asset?.kind !== 'pdf') error(400, 'Not a PDF asset');

		const uploadedAt = new Date();
		await db
			.insert(resumeFile)
			.values({ locale: l, assetId: id, uploadedAt })
			.onConflictDoUpdate({ target: resumeFile.locale, set: { assetId: id, uploadedAt } });
		return revalidate(RESUME_LINK_PATHS);
	}
);
