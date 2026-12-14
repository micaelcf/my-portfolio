import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { emptyDoc, type ExperienceDoc, type ProjectDoc } from '#lib/content/docs.ts';
import { entry, mediaAsset, mediaBlob } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { generateOg } from './generate.ts';

const t = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));
// Kit's `read()` needs a running server. In dev it reads the imported asset's root-relative
// path from disk; the same here, so the real `?url` font imports are exercised.
vi.mock('$app/server', () => ({
	read: (asset: string) =>
		new Response(readFileSync(resolve(asset.replace(/[?#].*$/, '').replace(/^\//, ''))))
}));

beforeAll(async () => {
	t.testDb = await createTestDb();
}, 60_000);
afterAll(() => t.testDb?.close());

async function insertPublished(kind: 'project' | 'experience', doc: ProjectDoc | ExperienceDoc) {
	const [{ id }] = await t.testDb.db
		.insert(entry)
		.values({ kind, draft: doc, published: doc, publishedAt: new Date() })
		.returning({ id: entry.id });
	return id;
}

describe('generateOg', () => {
	it(
		'stores one 1200×630 PNG per locale and records them on the project',
		{ timeout: 60_000 },
		async () => {
			const doc: ProjectDoc = {
				...emptyDoc('project'),
				slug: 'edge-dns',
				title: { en: 'Edge DNS platform', 'pt-BR': 'Plataforma de DNS na borda' },
				pitch: {
					en: 'Managed DNS at the edge.',
					'pt-BR': 'DNS gerenciado na borda, com ação rápida.'
				},
				stack: ['SvelteKit', 'Go', 'Postgres']
			};
			const id = await insertPublished('project', doc);

			const result = await generateOg(id);

			expect(result).not.toBeNull();
			const { en, 'pt-BR': pt } = result as { en: string; 'pt-BR': string };
			expect(en).not.toBe(pt);

			const [row] = await t.testDb.db
				.select({ ogAssets: entry.ogAssets })
				.from(entry)
				.where(eq(entry.id, id));
			expect(row.ogAssets).toEqual({ en, 'pt-BR': pt });

			for (const assetId of [en, pt]) {
				const [asset] = await t.testDb.db
					.select()
					.from(mediaAsset)
					.where(eq(mediaAsset.id, assetId));
				expect(asset).toMatchObject({ kind: 'og', width: 1200, height: 630 });
				const blobs = await t.testDb.db
					.select({ format: mediaBlob.format, bytes: mediaBlob.bytes })
					.from(mediaBlob)
					.where(eq(mediaBlob.assetId, assetId));
				expect(blobs).toHaveLength(1);
				expect(blobs[0].format).toBe('png');
				const meta = await sharp(blobs[0].bytes).metadata();
				expect([meta.format, meta.width, meta.height]).toEqual(['png', 1200, 630]);
			}
		}
	);

	it('returns null and leaves og_assets empty for kinds without OG images', async () => {
		const id = await insertPublished('experience', emptyDoc('experience'));

		expect(await generateOg(id)).toBeNull();

		const [row] = await t.testDb.db
			.select({ ogAssets: entry.ogAssets })
			.from(entry)
			.where(eq(entry.id, id));
		expect(row.ogAssets).toBeNull();
	});
});
