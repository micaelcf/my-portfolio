import { error } from '@sveltejs/kit';
import { and, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { DocByKind, EntryKind } from '#lib/content/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset, mediaBlob, mediaBytes, resumeFile } from '#lib/server/db/schema.ts';
import { MEDIA_FORMATS } from '#lib/server/media/formats.ts';
import { revalidate } from '#lib/server/revalidate.ts';

/** `failed`: `/media/…` paths whose cached copy could not be purged (see `revalidate`). */
export type DeleteMediaResult = { ok: true; failed: string[] } | { ok: false; usedBy: string[] };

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

/**
 * Hard delete. Refused while anything points at the asset: a `MediaRef` in any entry's draft or
 * published snapshot, a `/media/<hash>` link to one of its blobs that no other asset shares, an
 * entry's OG images, or a résumé slot. `usedBy` names each user so the owner knows where to remove
 * it first. Bytes no other asset uses are deleted with it, and their `/media/…` paths are
 * revalidated: the route is ISR without expiration, so the cached copy would be served forever.
 */
export async function deleteAsset(id: string): Promise<DeleteMediaResult> {
	const outcome = await db.transaction(async (tx) => {
		const [asset] = await tx
			.select({ id: mediaAsset.id })
			.from(mediaAsset)
			.where(eq(mediaAsset.id, id))
			.for('update');
		if (!asset) error(404, 'Media not found');

		const blobs = await tx
			.select({ hash: mediaBlob.hash, format: mediaBlob.format })
			.from(mediaBlob)
			.where(eq(mediaBlob.assetId, id));
		const hashes = blobs.map((b) => b.hash);
		// Locked before reading who else uses them, so an ingest reusing them (`key share`) is
		// either visible below or waits until these bytes are gone.
		if (hashes.length > 0) {
			await tx
				.select({ hash: mediaBytes.hash })
				.from(mediaBytes)
				.where(inArray(mediaBytes.hash, hashes))
				.for('update');
		}
		const shared =
			hashes.length === 0
				? []
				: await tx
						.selectDistinct({ hash: mediaBlob.hash })
						.from(mediaBlob)
						.where(and(inArray(mediaBlob.hash, hashes), ne(mediaBlob.assetId, id)));
		const sharedHashes = new Set(shared.map((b) => b.hash));
		const orphans = blobs.filter((b) => !sharedHashes.has(b.hash));

		const needles = [id, ...orphans.map((b) => b.hash)].map((n) => `%${n}%`);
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
		if (usedBy.length > 0) return { ok: false as const, usedBy };

		await tx.delete(mediaAsset).where(eq(mediaAsset.id, id));
		if (orphans.length > 0) {
			await tx.delete(mediaBytes).where(
				inArray(
					mediaBytes.hash,
					orphans.map((b) => b.hash)
				)
			);
		}
		return {
			ok: true as const,
			gone: orphans.map((b) => `/media/${b.hash}.${MEDIA_FORMATS[b.format].ext}`)
		};
	});

	if (!outcome.ok) return outcome;
	return { ok: true, ...(await revalidate(outcome.gone, { gone: outcome.gone })) };
}
