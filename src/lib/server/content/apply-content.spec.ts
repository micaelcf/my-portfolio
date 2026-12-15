import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import projects from '../../../../content/projects/index.ts';
import profile from '../../../../content/profile.ts';
import { applyContent } from '../../../../scripts/apply-content.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset } from '#lib/server/db/schema.ts';
import type { TestDb } from '#lib/server/db/test-db.ts';
import { ingestImage } from '#lib/server/media/ingest.ts';
import type * as Ingest from '#lib/server/media/ingest.ts';

const h = vi.hoisted(() => ({
	t: undefined as TestDb | undefined,
	/** `content/media/` file whose ingestion fails, standing in for any mid-import failure. */
	failOn: undefined as string | undefined
}));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/db/index.ts', async () => {
	const { createTestDb } = await import('#lib/server/db/test-db.ts');
	h.t = await createTestDb();
	return { db: h.t.db };
});
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
// Kit's `read()` needs a running server; read the `?url` font imports from disk, so the
// profile's real OG images are rendered and stored like in an import.
vi.mock('$app/server', () => ({
	read: (asset: string) =>
		new Response(readFileSync(resolve(asset.replace(/[?#].*$/, '').replace(/^\//, ''))))
}));
vi.mock('#lib/server/media/ingest.ts', async (importOriginal) => {
	const original = await importOriginal<typeof Ingest>();
	return {
		...original,
		ingestImage: (bytes: Uint8Array, name: string) =>
			name === h.failOn
				? Promise.reject(new Error(`cannot decode ${name}`))
				: original.ingestImage(bytes, name)
	};
});

afterAll(async () => {
	await h.t?.close();
});

describe('applyContent', () => {
	beforeAll(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it(
		'a failure part-way leaves the database as it found it, so the import can run again',
		{ timeout: 120_000 },
		async () => {
			// An image already in the library with the same bytes as the portrait: the import reuses
			// it, so it must survive the rollback.
			const { assetId: kept } = await ingestImage(
				readFileSync(`content/media/${profile.avatar.file}`),
				profile.avatar.file
			);
			// Fails after the profile (with its OG images) and every experience were published.
			h.failOn = projects.find((project) => project.cover !== null)?.cover?.file;
			expect(h.failOn).toBeDefined();

			await expect(applyContent()).rejects.toThrow(`cannot decode ${h.failOn}`);

			// content-import.ts refuses unless `entry` is empty.
			const [{ entries }] = await db.select({ entries: count() }).from(entry);
			expect(entries).toBe(0);
			const assets = await db.select({ id: mediaAsset.id }).from(mediaAsset);
			expect(assets).toEqual([{ id: kept }]);
			const [portrait] = await db.select().from(mediaAsset).where(eq(mediaAsset.id, kept));
			expect(portrait.kind).toBe('image');
		}
	);
});
