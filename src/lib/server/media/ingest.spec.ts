import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { mediaAsset, mediaBlob, mediaBytes } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { ingestImage, ingestPdf, MAX_UPLOAD_BYTES } from './ingest.ts';

const t = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));

beforeAll(async () => {
	t.testDb = await createTestDb();
}, 60_000);
afterAll(() => t.testDb?.close());

const MiB = 1024 * 1024;

/** True when a TIFF/EXIF block carries a GPS IFD pointer (tag 0x8825, little endian). */
const hasGpsIfd = (exif: Buffer) => exif.includes(Buffer.from([0x25, 0x88]));

async function blobsOf(assetId: string) {
	return t.testDb.db
		.select({
			hash: mediaBlob.hash,
			format: mediaBlob.format,
			width: mediaBlob.width,
			size: mediaBlob.size,
			bytes: mediaBytes.bytes
		})
		.from(mediaBlob)
		.innerJoin(mediaBytes, eq(mediaBytes.hash, mediaBlob.hash))
		.where(eq(mediaBlob.assetId, assetId));
}

describe('ingestImage', () => {
	it('stores 6 hashed variants without EXIF', { timeout: 60_000 }, async () => {
		const jpeg = await sharp({
			create: { width: 3000, height: 2000, channels: 3, background: '#3a6ea5' }
		})
			.jpeg({ quality: 90 })
			.withExif({
				IFD0: { Make: 'TestCam' },
				IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 33/1 0/1' }
			})
			.toBuffer();
		const input = await sharp(jpeg).metadata();
		expect(input.exif && hasGpsIfd(input.exif)).toBe(true);

		const { assetId } = await ingestImage(jpeg, 'photo.jpg');

		const blobs = await blobsOf(assetId);
		expect(blobs.map((b) => `${b.format}@${b.width}`).sort()).toEqual(
			['avif@1280', 'avif@1920', 'avif@640', 'webp@1280', 'webp@1920', 'webp@640'].sort()
		);
		for (const blob of blobs) {
			expect(blob.hash).toBe(createHash('sha256').update(blob.bytes).digest('hex'));
			const meta = await sharp(blob.bytes).metadata();
			expect(meta.format).toBe(blob.format === 'avif' ? 'heif' : 'webp');
			expect(meta.width).toBe(blob.width);
			expect(meta.exif).toBeUndefined();
		}

		const [asset] = await t.testDb.db.select().from(mediaAsset).where(eq(mediaAsset.id, assetId));
		expect(asset).toMatchObject({
			kind: 'image',
			originalName: 'photo.jpg',
			width: 3000,
			height: 2000
		});
	});

	it(
		'collapses widths of a small image and dedupe survives re-ingest',
		{ timeout: 60_000 },
		async () => {
			const png = await sharp({
				create: { width: 500, height: 400, channels: 3, background: '#bef264' }
			})
				.png()
				.toBuffer();

			const first = await ingestImage(png, 'small.png');
			const blobs = await blobsOf(first.assetId);
			expect(blobs.length).toBeLessThanOrEqual(2);
			expect(blobs.every((b) => b.width === 500)).toBe(true);
			expect(first.created.sort()).toEqual(blobs.map((b) => `/media/${b.hash}.${b.format}`).sort());

			const second = await ingestImage(png, 'small.png');
			expect(second).toEqual({ assetId: first.assetId, created: [] });
			const all = await t.testDb.db.select({ hash: mediaBytes.hash }).from(mediaBytes);
			expect(new Set(all.map((b) => b.hash)).size).toBe(all.length);
		}
	);

	it(
		'an image whose variants are partly stored already still gets every variant',
		{ timeout: 60_000 },
		async () => {
			// The 1280 px image resized to 640 px is pixel-identical to the 640 px one, so both
			// encode the same 640 px AVIF and WebP bytes.
			const solid = (width: number, height: number) =>
				sharp({ create: { width, height, channels: 3, background: '#7c3aed' } })
					.png()
					.toBuffer();
			const small = await ingestImage(await solid(640, 512), 'small.png');
			const large = await ingestImage(await solid(1280, 1024), 'large.png');

			expect(large.assetId).not.toBe(small.assetId);
			const smallBlobs = await blobsOf(small.assetId);
			const largeBlobs = await blobsOf(large.assetId);
			// Only the 1280 px bytes are new; the shared 640 px ones were stored by the first ingest.
			expect(large.created.sort()).toEqual(
				largeBlobs
					.filter((b) => b.width === 1280)
					.map((b) => `/media/${b.hash}.${b.format}`)
					.sort()
			);
			expect(smallBlobs.map((b) => `${b.format}@${b.width}`).sort()).toEqual([
				'avif@640',
				'webp@640'
			]);
			expect(largeBlobs.map((b) => `${b.format}@${b.width}`).sort()).toEqual([
				'avif@1280',
				'avif@640',
				'webp@1280',
				'webp@640'
			]);
			const shared = largeBlobs.filter((b) => smallBlobs.some((s) => s.hash === b.hash));
			expect(shared).toHaveLength(2);
		}
	);

	it(
		're-encodes a variant that would exceed the cap, so every stored blob fits a response',
		{ timeout: 120_000 },
		async () => {
			// Noise encodes poorly: this ~2 MB JPEG yields a ~5 MB WebP at quality 80, over
			// Vercel's 4.5 MB response limit.
			const jpeg = await sharp({
				create: {
					width: 1920,
					height: 5000,
					channels: 3,
					background: '#808080',
					noise: { type: 'gaussian', mean: 128, sigma: 120 }
				}
			})
				.jpeg({ quality: 25 })
				.toBuffer();
			expect(jpeg.byteLength).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);

			const { assetId } = await ingestImage(jpeg, 'noise.jpg');

			const blobs = await blobsOf(assetId);
			expect(blobs.map((b) => `${b.format}@${b.width}`).sort()).toEqual(
				['avif@1280', 'avif@1920', 'avif@640', 'webp@1280', 'webp@1920', 'webp@640'].sort()
			);
			for (const blob of blobs) {
				expect(blob.bytes.byteLength).toBe(blob.size);
				expect(blob.size).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
			}
		}
	);

	it(
		'an animated GIF keeps its frames as animated WebP only, sized by one frame',
		{ timeout: 60_000 },
		async () => {
			const frame = (background: string) =>
				sharp({ create: { width: 800, height: 450, channels: 3, background } })
					.png()
					.toBuffer();
			const gif = await sharp(await Promise.all(['#e11d48', '#2563eb', '#15803d'].map(frame)), {
				join: { animated: true }
			})
				.gif()
				.toBuffer();

			const { assetId } = await ingestImage(gif, 'recording.gif');

			const [asset] = await t.testDb.db.select().from(mediaAsset).where(eq(mediaAsset.id, assetId));
			expect([asset.width, asset.height]).toEqual([800, 450]);
			const blobs = await blobsOf(assetId);
			expect(new Set(blobs.map((b) => b.format))).toEqual(new Set(['webp']));
			// 1280 and 1920 would enlarge the 800 px source: they collapse onto the 800 px variant.
			const frames = await Promise.all(
				blobs.map(async (blob) => {
					const out = await sharp(blob.bytes, { animated: true }).metadata();
					return [out.width, out.pageHeight, out.pages] as const;
				})
			);
			expect(frames.sort((a, b) => a[0] - b[0])).toEqual([
				[640, 360, 3],
				[800, 450, 3]
			]);
		}
	);
});

describe('ingestPdf', () => {
	const pdf = (size: number) => {
		const bytes = Buffer.alloc(size, 0x20);
		bytes.write('%PDF-1.7\n', 0, 'latin1');
		return bytes;
	};

	it('pdf without the magic bytes is rejected', async () => {
		const notPdf = Buffer.from('<html>%PDF-1.7</html>'.padEnd(10_000, ' '), 'latin1');
		await expect(ingestPdf(notPdf, 'fake.pdf')).rejects.toThrow('not_pdf');
	});

	it('pdf over 4 MiB is rejected', async () => {
		await expect(ingestPdf(pdf(4 * MiB + 1), 'big.pdf')).rejects.toThrow('too_large');
	});

	it('pdf of 10 KB is stored as one pdf blob', async () => {
		const bytes = pdf(10_000);
		const { assetId, hash } = await ingestPdf(bytes, 'resume-en.pdf');

		const blobs = await blobsOf(assetId);
		expect(blobs).toHaveLength(1);
		expect(blobs[0].format).toBe('pdf');
		expect(blobs[0].hash).toBe(hash);
		expect(hash).toBe(createHash('sha256').update(bytes).digest('hex'));
		expect(Buffer.compare(blobs[0].bytes, bytes)).toBe(0);

		const [asset] = await t.testDb.db.select().from(mediaAsset).where(eq(mediaAsset.id, assetId));
		expect(asset.kind).toBe('pdf');
	});
});
