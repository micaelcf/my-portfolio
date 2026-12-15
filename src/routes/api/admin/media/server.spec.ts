import { createHash } from 'node:crypto';
import { isHttpError } from '@sveltejs/kit';
import type { User } from 'better-auth';
import { count, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { mediaAsset, mediaBlob } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { config, POST } from './+server.ts';

const t = vi.hoisted(() => ({
	testDb: undefined as unknown as TestDb,
	locals: {} as { user?: User },
	revalidate: vi.fn<(paths: string[]) => Promise<{ failed: string[] }>>(() =>
		Promise.resolve({ failed: [] })
	)
}));
vi.mock('#lib/server/revalidate.ts', () => ({ revalidate: t.revalidate }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));
vi.mock('$app/server', () => ({ getRequestEvent: () => ({ locals: t.locals }) }));

const owner: User = {
	id: 'u1',
	name: 'Owner',
	email: 'owner@example.com',
	emailVerified: true,
	image: null,
	createdAt: new Date(0),
	updatedAt: new Date(0)
};

const MiB = 1024 * 1024;
let jpeg: Uint8Array<ArrayBuffer>;

beforeAll(async () => {
	t.testDb = await createTestDb();
	const encoded = await sharp({
		create: {
			width: 1400,
			height: 1050,
			channels: 3,
			background: '#808080',
			noise: { type: 'gaussian', mean: 128, sigma: 40 }
		}
	})
		.jpeg({ quality: 92 })
		.toBuffer();
	jpeg = new Uint8Array(encoded);
}, 60_000);
afterAll(() => t.testDb?.close());
beforeEach(() => {
	t.locals = {};
	t.revalidate.mockClear();
});

/** A multipart request with the real body and the `content-length` a browser would send. */
async function upload(file: Blob, name: string, headers: Record<string, string> = {}) {
	const form = new FormData();
	form.set('file', file, name);
	const encoded = new Response(form);
	const body = new Uint8Array(await encoded.arrayBuffer());
	const request = new Request('http://localhost/api/admin/media', {
		method: 'POST',
		headers: {
			'content-type': encoded.headers.get('content-type') as string,
			'content-length': String(body.byteLength),
			...headers
		},
		body
	});
	return POST({ request } as Parameters<typeof POST>[0]);
}

async function status(promise: Response | Promise<Response>): Promise<number> {
	try {
		return (await promise).status;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

const assetCount = async () => (await t.testDb.db.select({ n: count() }).from(mediaAsset))[0].n;

describe('POST /api/admin/media', () => {
	it(
		'stores a ~1 MB JPEG for the owner and returns its asset id',
		{ timeout: 60_000 },
		async () => {
			expect(jpeg.byteLength).toBeGreaterThan(0.9 * 1e6);
			t.locals = { user: owner };

			const res = await upload(new Blob([jpeg], { type: 'image/jpeg' }), 'photo.jpg');

			expect(res.status).toBe(200);
			const { assetId } = (await res.json()) as { assetId: string };
			const [asset] = await t.testDb.db.select().from(mediaAsset).where(eq(mediaAsset.id, assetId));
			expect(asset).toMatchObject({ kind: 'image', originalName: 'photo.jpg', width: 1400 });
			const blobs = await t.testDb.db
				.select({ format: mediaBlob.format })
				.from(mediaBlob)
				.where(eq(mediaBlob.assetId, assetId));
			expect(blobs.length).toBeGreaterThan(0);
		}
	);

	it(
		'revalidates the paths of newly stored bytes, and none when the same file comes again',
		{ timeout: 60_000 },
		async () => {
			t.locals = { user: owner };
			const pdf = Buffer.alloc(10_000, 0x20);
			pdf.write('%PDF-1.7\n', 0, 'latin1');
			pdf.write('revalidate-test', 100, 'latin1');
			const hash = createHash('sha256').update(pdf).digest('hex');

			const first = await upload(new Blob([pdf], { type: 'application/pdf' }), 'cv.pdf');
			expect(first.status).toBe(200);
			expect(t.revalidate.mock.calls).toEqual([[[`/media/${hash}.pdf`]]]);

			t.revalidate.mockClear();
			const again = await upload(new Blob([pdf], { type: 'application/pdf' }), 'cv.pdf');
			expect(again.status).toBe(200);
			expect(t.revalidate).not.toHaveBeenCalled();
		}
	);

	it('answers 413 when content-length exceeds 4 MiB', async () => {
		t.locals = { user: owner };
		const before = await assetCount();

		const res = upload(new Blob([jpeg], { type: 'image/jpeg' }), 'photo.jpg', {
			'content-length': String(4 * MiB + 1)
		});

		expect(await status(res)).toBe(413);
		expect(await assetCount()).toBe(before);
	});

	it('answers 401 without a session and stores nothing', async () => {
		const before = await assetCount();

		const res = upload(new Blob([jpeg], { type: 'image/jpeg' }), 'photo.jpg');

		expect(await status(res)).toBe(401);
		expect(await assetCount()).toBe(before);
	});

	it('allows 60 s for the encode', () => {
		expect(config.maxDuration).toBe(60);
	});
});
