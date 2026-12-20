import { hash } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import sharp, { type Sharp } from 'sharp';
import { db } from '#lib/server/db/index.ts';
import {
	mediaAsset,
	mediaBlob,
	mediaBytes,
	type mediaFormat,
	type mediaKind
} from '#lib/server/db/schema.ts';
import { MEDIA_FORMATS } from '#lib/server/media/formats.ts';

/**
 * Upload cap and stored-blob cap (Vercel's request and response body limit is 4.5 MB). The upload
 * route and `ingestPdf` enforce it on input, `ingestImage` on every encoded variant.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Responsive widths. Widths above the source collapse onto identical bytes (hash dedupe). */
export const IMAGE_WIDTHS = [640, 1280, 1920] as const;

type MediaKind = (typeof mediaKind.enumValues)[number];
type MediaFormat = (typeof mediaFormat.enumValues)[number];

/**
 * Variant encoders, each with a quality ladder: noisy, tall images can encode larger than the
 * input, so a variant over `MAX_UPLOAD_BYTES` is re-encoded at the next quality down.
 */
const ENCODINGS = [
	{
		format: 'avif',
		qualities: [50, 35, 20],
		encode: (image: Sharp, quality: number) => image.avif({ quality, effort: 3 })
	},
	{
		format: 'webp',
		qualities: [80, 60, 40, 20],
		encode: (image: Sharp, quality: number) => image.webp({ quality })
	}
] as const;

/** `too_long`: an animation with more frames × pixels than `ANIMATED_PIXEL_LIMIT`. */
export type MediaErrorCode = 'too_large' | 'too_long' | 'not_pdf' | 'invalid_image';

/** Rejected input. The upload route maps the code to a 4xx status. */
export class MediaError extends Error {
	constructor(readonly code: MediaErrorCode) {
		super(code);
		this.name = 'MediaError';
	}
}

type BlobInput = { format: MediaFormat; width: number | null; bytes: Buffer };
type AssetInput = {
	kind: MediaKind;
	originalName: string;
	width: number | null;
	height: number | null;
};

/**
 * `created` lists the `/media/<hash>.<ext>` paths of bytes this ingest stored for the first time.
 * One of them may have been deleted before, leaving a cached 404 at its path: the upload route
 * revalidates them.
 */
export type Ingested = { assetId: string; created: string[] };

/**
 * Inserts the asset and its blobs in one transaction. Bytes are content-addressed: bytes whose
 * hash is already stored are not sent again, and another asset sharing some of them keeps its own
 * blob rows. When an asset of the same kind has exactly these blobs, the same bytes were ingested
 * before and that asset is returned instead of a duplicate.
 */
async function store(asset: AssetInput, blobs: BlobInput[]): Promise<Ingested> {
	const unique = new Map<string, BlobInput>();
	for (const blob of blobs) unique.set(hash('sha256', blob.bytes, 'hex'), blob);
	const hashes = [...unique.keys()];

	return db.transaction(async (tx) => {
		const [same] = await tx
			.select({ assetId: mediaBlob.assetId })
			.from(mediaBlob)
			.innerJoin(mediaAsset, eq(mediaAsset.id, mediaBlob.assetId))
			.where(
				and(
					eq(mediaAsset.kind, asset.kind),
					inArray(
						mediaBlob.assetId,
						tx
							.select({ assetId: mediaBlob.assetId })
							.from(mediaBlob)
							.where(inArray(mediaBlob.hash, hashes))
					)
				)
			)
			.groupBy(mediaBlob.assetId)
			.having(sql`count(*) = ${hashes.length} and bool_and(${inArray(mediaBlob.hash, hashes)})`)
			.limit(1);
		if (same) return { assetId: same.assetId, created: [] };

		// `key share` keeps a concurrent `deleteAsset` from removing bytes this asset is reusing.
		const stored = await tx
			.select({ hash: mediaBytes.hash })
			.from(mediaBytes)
			.where(inArray(mediaBytes.hash, hashes))
			.for('key share');
		const storedHashes = new Set(stored.map((row) => row.hash));
		const missing = [...unique].filter(([h]) => !storedHashes.has(h));
		const inserted =
			missing.length === 0
				? []
				: await tx
						.insert(mediaBytes)
						.values(missing.map(([h, blob]) => ({ hash: h, bytes: blob.bytes })))
						.onConflictDoNothing({ target: mediaBytes.hash })
						.returning({ hash: mediaBytes.hash });
		const insertedHashes = new Set(inserted.map((row) => row.hash));
		const created = missing.flatMap(([h, blob]) =>
			insertedHashes.has(h) ? [`/media/${h}.${MEDIA_FORMATS[blob.format].ext}`] : []
		);

		const [{ id }] = await tx.insert(mediaAsset).values(asset).returning({ id: mediaAsset.id });
		await tx.insert(mediaBlob).values(
			[...unique].map(([h, blob]) => ({
				assetId: id,
				hash: h,
				format: blob.format,
				width: blob.width,
				size: blob.bytes.byteLength
			}))
		);
		return { assetId: id, created };
	});
}

/**
 * Pixels across all frames an animated image may decode to (a still image gets 50 M): an 8 s,
 * 1280×800 screen recording at 10 fps is about 80 M. Decoded RGBA is 4 bytes a pixel, and the
 * function has room for a few hundred MB, not more.
 */
const ANIMATED_PIXEL_LIMIT = 100_000_000;

/**
 * Decodes once, then encodes AVIF + WebP at each of `IMAGE_WIDTHS`, each within
 * `MAX_UPLOAD_BYTES` (`too_large` when even the lowest quality is over). An animated image (a GIF
 * screen recording, an animated WebP) keeps its frames as animated WebP only: AVIF variants would
 * be still, and `<picture>` would prefer them. EXIF (GPS included) is dropped because
 * `withMetadata()` is never called; `autoOrient` bakes the orientation in.
 */
export async function ingestImage(bytes: Uint8Array, originalName: string): Promise<Ingested> {
	if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new MediaError('too_large');

	let blobs: BlobInput[];
	let width: number;
	let height: number;
	try {
		const probe = await sharp(bytes, { failOn: 'warning' }).metadata();
		const pages = probe.pages ?? 1;
		const animated = pages > 1;
		// Refused before decoding every frame, with its own code: "export a smaller JPEG" is no
		// answer for a recording.
		if (
			animated &&
			probe.width * (probe.pageHeight ?? probe.height) * pages > ANIMATED_PIXEL_LIMIT
		) {
			throw new MediaError('too_long');
		}
		// Animated formats carry no EXIF orientation, so their frames are never rotated.
		const base = sharp(bytes, {
			autoOrient: !animated,
			failOn: 'warning',
			animated,
			limitInputPixels: animated ? ANIMATED_PIXEL_LIMIT : 50_000_000
		});
		const meta = await base.metadata();
		// An animated image stacks its frames: its size is one frame's.
		({ width, height } = animated
			? { width: meta.width, height: meta.pageHeight ?? meta.height / pages }
			: meta.autoOrient);
		const encodings = animated ? ENCODINGS.filter((e) => e.format === 'webp') : ENCODINGS;
		blobs = [];
		for (const w of IMAGE_WIDTHS) {
			const resized = base.clone().resize({ width: w, withoutEnlargement: true });
			const variants = await Promise.all(
				encodings.map(async ({ format, qualities, encode }) => {
					for (const quality of qualities) {
						const { data, info } = await encode(resized.clone(), quality).toBuffer({
							resolveWithObject: true
						});
						if (data.byteLength <= MAX_UPLOAD_BYTES)
							return { format, width: info.width, bytes: data };
					}
					throw new MediaError('too_large');
				})
			);
			blobs.push(...variants);
		}
	} catch (e) {
		if (e instanceof MediaError) throw e;
		throw new MediaError('invalid_image');
	}

	return store({ kind: 'image', originalName, width, height }, blobs);
}

const PDF_MAGIC = Buffer.from('%PDF-', 'latin1');

/** Stores a PDF as one `pdf` blob, unprocessed. */
export async function ingestPdf(
	bytes: Uint8Array,
	originalName: string
): Promise<Ingested & { hash: string }> {
	if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new MediaError('too_large');
	const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (!buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) throw new MediaError('not_pdf');

	const stored = await store({ kind: 'pdf', originalName, width: null, height: null }, [
		{ format: 'pdf', width: null, bytes: buffer }
	]);
	return { ...stored, hash: hash('sha256', buffer, 'hex') };
}

/** Stores a rendered Open Graph PNG as one `png` blob of an `og` asset. */
export async function ingestOg(png: Uint8Array, name: string): Promise<Ingested> {
	const buffer = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
	const { width, height } = await sharp(buffer).metadata();
	return store({ kind: 'og', originalName: name, width, height }, [
		{ format: 'png', width, bytes: buffer }
	]);
}
