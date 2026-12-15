import { error } from '@sveltejs/kit';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import * as v from 'valibot';
import { command, query } from '$app/server';
import { LOCALES, type Locale } from '#lib/i18n/locale.ts';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { db } from '#lib/server/db/index.ts';
import { mediaAsset, mediaBlob, resumeFile } from '#lib/server/db/schema.ts';
import { deleteAsset } from '#lib/server/media/delete.ts';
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

/** Hard delete, refused while anything uses the asset (`deleteAsset`). */
export const deleteMedia = command(assetId, (id) => {
	requireOwner();
	return deleteAsset(id);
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
