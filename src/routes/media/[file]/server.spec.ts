import { createHash } from 'node:crypto';
import { isHttpError } from '@sveltejs/kit';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { mediaAsset, mediaBlob, mediaBytes } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { config, GET } from './+server.ts';

const t = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));

let webp: Buffer;
let hash: string;

beforeAll(async () => {
	t.testDb = await createTestDb();
	webp = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#bef264' } })
		.webp()
		.toBuffer();
	hash = createHash('sha256').update(webp).digest('hex');
	const [{ id }] = await t.testDb.db
		.insert(mediaAsset)
		.values({ kind: 'image', originalName: 'x.png', width: 64, height: 48 })
		.returning({ id: mediaAsset.id });
	await t.testDb.db.insert(mediaBytes).values({ hash, bytes: webp });
	await t.testDb.db
		.insert(mediaBlob)
		.values({ hash, assetId: id, format: 'webp', width: 64, size: webp.byteLength });
}, 60_000);
afterAll(() => t.testDb?.close());

type Event = Parameters<typeof GET>[0];
const get = (file: string) => GET({ params: { file } } as Event);

async function status(promise: Response | Promise<Response>): Promise<number> {
	try {
		return (await promise).status;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

describe('GET /media/[file]', () => {
	it('serves a webp blob immutably with nosniff', async () => {
		const res = await get(`${hash}.webp`);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/webp');
		expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
		expect(res.headers.get('x-content-type-options')).toBe('nosniff');
		expect(Buffer.compare(Buffer.from(await res.arrayBuffer()), webp)).toBe(0);
	});

	it('404s when the extension does not match the blob format', async () => {
		expect(await status(get(`${hash}.avif`))).toBe(404);
	});

	it('404s for a name that is not <sha256>.<ext>', async () => {
		expect(await status(get('xyz.webp'))).toBe(404);
		expect(await status(get(`${hash.toUpperCase()}.webp`))).toBe(404);
	});

	it('404s for a well-formed hash that is not stored', async () => {
		expect(await status(get(`${'0'.repeat(64)}.webp`))).toBe(404);
	});

	it('is ISR-cached without expiration', () => {
		expect(config.isr).toMatchObject({ expiration: false });
	});
});
