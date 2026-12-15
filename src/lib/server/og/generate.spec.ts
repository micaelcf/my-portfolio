import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { count, eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi
} from 'vite-plus/test';
import { emptyDoc, type ExperienceDoc, type ProjectDoc } from '#lib/content/docs.ts';
import { entry, mediaAsset, mediaBlob, mediaBytes } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import type * as Ingest from '#lib/server/media/ingest.ts';
import { discardUnrecordedOg, generateOg } from './generate.ts';

const t = vi.hoisted(() => ({
	testDb: undefined as unknown as TestDb,
	/**
	 * OG file name suffix whose storage fails, standing in for any one-locale failure. It fails
	 * only once the other locale's image is stored, the order that leaves a stray asset.
	 */
	failOg: undefined as string | undefined,
	stored: Promise.withResolvers<void>()
}));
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
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
vi.mock('#lib/server/media/ingest.ts', async (importOriginal) => {
	const original = await importOriginal<typeof Ingest>();
	return {
		...original,
		ingestOg: async (png: Uint8Array, name: string) => {
			if (t.failOg !== undefined && name.endsWith(t.failOg)) {
				await t.stored.promise;
				throw new Error(`cannot store ${name}`);
			}
			const result = await original.ingestOg(png, name);
			t.stored.resolve();
			return result;
		}
	};
});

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
					.select({ format: mediaBlob.format, bytes: mediaBytes.bytes })
					.from(mediaBlob)
					.innerJoin(mediaBytes, eq(mediaBytes.hash, mediaBlob.hash))
					.where(eq(mediaBlob.assetId, assetId));
				expect(blobs).toHaveLength(1);
				expect(blobs[0].format).toBe('png');
				const meta = await sharp(blobs[0].bytes).metadata();
				expect([meta.format, meta.width, meta.height]).toEqual(['png', 1200, 630]);
			}
		}
	);

	describe('when one locale fails', () => {
		beforeEach(() => {
			t.stored = Promise.withResolvers<void>();
		});
		afterEach(() => {
			t.failOg = undefined;
		});

		const ogCount = async () =>
			(
				await t.testDb.db.select({ n: count() }).from(mediaAsset).where(eq(mediaAsset.kind, 'og'))
			)[0].n;

		const card = (slug: string): ProjectDoc => ({
			...emptyDoc('project'),
			slug,
			title: { en: `Card ${slug}`, 'pt-BR': `Cartão ${slug}` },
			pitch: { en: 'A pitch.', 'pt-BR': 'Um resumo.' },
			stack: ['Go']
		});

		it(
			'rejects, records nothing and keeps no stray asset for the locale that succeeded',
			{ timeout: 60_000 },
			async () => {
				const id = await insertPublished('project', card('half-failed'));
				const before = await ogCount();
				t.failOg = '-pt-BR.png';

				await expect(generateOg(id)).rejects.toThrow(
					'cannot store og-project-half-failed-pt-BR.png'
				);

				expect(await ogCount()).toBe(before);
				const [row] = await t.testDb.db
					.select({ ogAssets: entry.ogAssets })
					.from(entry)
					.where(eq(entry.id, id));
				expect(row.ogAssets).toBeNull();
			}
		);

		it(
			'keeps the recorded images when the locale that succeeded resolved to one of them',
			{ timeout: 60_000 },
			async () => {
				const id = await insertPublished('project', card('regenerated'));
				const recorded = await generateOg(id);
				t.failOg = '-pt-BR.png';

				// Same card: the English image dedupes to the asset already recorded on the entry.
				await expect(generateOg(id)).rejects.toThrow('cannot store');

				const [row] = await t.testDb.db
					.select({ ogAssets: entry.ogAssets })
					.from(entry)
					.where(eq(entry.id, id));
				expect(row.ogAssets).toEqual(recorded);
				const kept = await t.testDb.db
					.select({ id: mediaAsset.id })
					.from(mediaAsset)
					.where(eq(mediaAsset.id, recorded?.en ?? ''));
				expect(kept).toHaveLength(1);
			}
		);
	});

	it('the orphan sweep deletes only old OG images no entry records', async () => {
		const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
		const insertAsset = async (kind: 'og' | 'image', createdAt: Date) =>
			(
				await t.testDb.db
					.insert(mediaAsset)
					.values({ kind, originalName: `${kind}.png`, createdAt })
					.returning({ id: mediaAsset.id })
			)[0].id;
		const orphan = await insertAsset('og', hourAgo);
		const fresh = await insertAsset('og', new Date());
		const recordedEn = await insertAsset('og', hourAgo);
		const recordedPt = await insertAsset('og', hourAgo);
		const image = await insertAsset('image', hourAgo);
		const id = await insertPublished('project', emptyDoc('project'));
		await t.testDb.db
			.update(entry)
			.set({ ogAssets: { en: recordedEn, 'pt-BR': recordedPt } })
			.where(eq(entry.id, id));

		await discardUnrecordedOg();

		const left = await t.testDb.db
			.select({ id: mediaAsset.id })
			.from(mediaAsset)
			.where(inArray(mediaAsset.id, [orphan, fresh, recordedEn, recordedPt, image]));
		expect(left.map((row) => row.id).sort()).toEqual([fresh, recordedEn, recordedPt, image].sort());
	});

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
