import { isHttpError } from '@sveltejs/kit';
import { eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { MediaRef } from '#lib/content/docs.ts';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { entry, mediaAsset, mediaBlob, mediaBytes } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { deleteAsset } from './delete.ts';
import { ingestImage } from './ingest.ts';

const t = vi.hoisted(() => ({
	testDb: undefined as unknown as TestDb,
	revalidate: vi.fn<
		(paths: string[], options?: { gone?: string[] }) => Promise<{ failed: string[] }>
	>(() => Promise.resolve({ failed: [] }))
}));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));
vi.mock('#lib/server/revalidate.ts', () => ({ revalidate: t.revalidate }));

beforeAll(async () => {
	t.testDb = await createTestDb();
}, 60_000);
afterAll(() => t.testDb?.close());
beforeEach(() => {
	t.revalidate.mockClear();
});

/** A solid PNG. Each test uses its own colour, so its variants share bytes only on purpose. */
async function image(width: number, height: number, background: string) {
	return sharp({ create: { width, height, channels: 3, background } })
		.png()
		.toBuffer();
}

async function blobsOf(assetId: string) {
	return t.testDb.db
		.select({ hash: mediaBlob.hash, format: mediaBlob.format })
		.from(mediaBlob)
		.where(eq(mediaBlob.assetId, assetId));
}

async function storedBytes(hashes: string[]) {
	const rows = await t.testDb.db
		.select({ hash: mediaBytes.hash })
		.from(mediaBytes)
		.where(inArray(mediaBytes.hash, hashes));
	return rows.map((r) => r.hash).sort();
}

const ref = (assetId: string): MediaRef => ({ assetId, alt: { en: 'Alt', 'pt-BR': 'Alt' } });

describe('deleteAsset', () => {
	it('refuses an asset only the published snapshot uses, naming the entry', async () => {
		const { assetId } = await ingestImage(await image(320, 240, '#ef4444'), 'published.png');
		const doc = fixtureDoc('testimonial');
		await t.testDb.db.insert(entry).values({
			kind: 'testimonial',
			draft: { ...doc, avatar: null },
			published: { ...doc, avatar: ref(assetId) }
		});

		expect(await deleteAsset(assetId)).toEqual({ ok: false, usedBy: ['testimonial “Jordan Lee”'] });
		expect(await blobsOf(assetId)).toHaveLength(2);
		expect(t.revalidate).not.toHaveBeenCalled();
	});

	it('refuses an asset only the draft uses', async () => {
		const { assetId } = await ingestImage(await image(320, 240, '#22c55e'), 'draft.png');
		const doc = fixtureDoc('testimonial');
		await t.testDb.db.insert(entry).values({
			kind: 'testimonial',
			draft: { ...doc, author: 'Draft Only', avatar: ref(assetId) }
		});

		expect(await deleteAsset(assetId)).toEqual({ ok: false, usedBy: ['testimonial “Draft Only”'] });
	});

	it('deletes an unused asset with its bytes and revalidates their cached paths', async () => {
		const { assetId } = await ingestImage(await image(320, 240, '#3b82f6'), 'unused.png');
		const blobs = await blobsOf(assetId);
		const paths = blobs.map((b) => `/media/${b.hash}.${b.format}`).sort();

		expect(await deleteAsset(assetId)).toEqual({ ok: true, failed: [] });

		expect(await t.testDb.db.select().from(mediaAsset).where(eq(mediaAsset.id, assetId))).toEqual(
			[]
		);
		expect(await storedBytes(blobs.map((b) => b.hash))).toEqual([]);
		expect(t.revalidate).toHaveBeenCalledTimes(1);
		const [revalidated, options] = t.revalidate.mock.calls[0];
		expect([...revalidated].sort()).toEqual(paths);
		expect([...(options?.gone ?? [])].sort()).toEqual(paths);
	});

	it('keeps bytes another asset shares, and a link to them does not block the delete', async () => {
		// The 1280 px image resized to 640 px encodes to the same bytes as the 640 px image.
		const background = '#0e7490';
		const small = await ingestImage(await image(640, 512, background), 'small.png');
		const large = await ingestImage(await image(1280, 1024, background), 'large.png');
		const smallBlobs = await blobsOf(small.assetId);
		const largeBlobs = await blobsOf(large.assetId);
		const sharedHash = smallBlobs[0].hash;
		expect(largeBlobs.map((b) => b.hash)).toContain(sharedHash);

		const project = fixtureDoc('project');
		project.slug = 'shared-bytes';
		project.cover = null;
		project.gallery = [];
		project.body.en = `![diagram](/media/${sharedHash}.${smallBlobs[0].format})`;
		await t.testDb.db.insert(entry).values({ kind: 'project', draft: project });

		const removed = largeBlobs.filter((b) => !smallBlobs.some((s) => s.hash === b.hash));
		expect(await deleteAsset(large.assetId)).toEqual({ ok: true, failed: [] });

		expect(await storedBytes(smallBlobs.map((b) => b.hash))).toEqual(
			smallBlobs.map((b) => b.hash).sort()
		);
		expect(await storedBytes(removed.map((b) => b.hash))).toEqual([]);
		expect(await blobsOf(small.assetId)).toHaveLength(2);
		const [revalidated] = t.revalidate.mock.calls[0];
		expect([...revalidated].sort()).toEqual(
			removed.map((b) => `/media/${b.hash}.${b.format}`).sort()
		);

		// The small asset's bytes are no longer shared: the body link now blocks its deletion.
		expect(await deleteAsset(small.assetId)).toEqual({
			ok: false,
			usedBy: [`project “${project.title.en}”`]
		});
	});

	it('404s for an unknown asset', async () => {
		const outcome = await deleteAsset('00000000-0000-4000-8000-000000000099').catch(
			(e: unknown) => e
		);
		expect(isHttpError(outcome) && outcome.status).toBe(404);
	});
});
