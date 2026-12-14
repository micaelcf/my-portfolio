import { hash } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '#lib/server/db/index.ts';
import { mediaAsset, mediaBlob, type mediaFormat, type mediaKind } from '#lib/server/db/schema.ts';

/** Upload cap (Vercel's body limit is 4.5 MB). The upload route and `ingestPdf` enforce it. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Responsive widths. Widths above the source collapse onto identical bytes (hash dedupe). */
export const IMAGE_WIDTHS = [640, 1280, 1920] as const;

type MediaKind = (typeof mediaKind.enumValues)[number];
type MediaFormat = (typeof mediaFormat.enumValues)[number];

export type MediaErrorCode = 'too_large' | 'not_pdf' | 'invalid_image';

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
 * Inserts the asset and its blobs in one transaction. Blobs are content-addressed: a hash
 * that already exists is skipped (`on conflict do nothing`), and when every hash already
 * exists the same bytes were ingested before, so the existing asset is returned instead
 * of creating an asset with no blobs.
 */
async function store(asset: AssetInput, blobs: BlobInput[]): Promise<{ assetId: string }> {
	const unique = new Map<string, BlobInput>();
	for (const blob of blobs) unique.set(hash('sha256', blob.bytes, 'hex'), blob);
	const hashes = [...unique.keys()];

	return db.transaction(async (tx) => {
		const existing = await tx
			.select({ hash: mediaBlob.hash, assetId: mediaBlob.assetId })
			.from(mediaBlob)
			.where(inArray(mediaBlob.hash, hashes));
		const owners = new Set(existing.map((row) => row.assetId));
		if (existing.length === hashes.length && owners.size === 1) {
			return { assetId: existing[0].assetId };
		}

		const [{ id }] = await tx.insert(mediaAsset).values(asset).returning({ id: mediaAsset.id });
		await tx
			.insert(mediaBlob)
			.values(
				hashes.map((h) => {
					const blob = unique.get(h) as BlobInput;
					return {
						hash: h,
						assetId: id,
						format: blob.format,
						width: blob.width,
						size: blob.bytes.byteLength,
						bytes: blob.bytes
					};
				})
			)
			.onConflictDoNothing({ target: mediaBlob.hash });
		return { assetId: id };
	});
}

/**
 * Decodes once, then encodes AVIF + WebP at each of `IMAGE_WIDTHS`. EXIF (GPS included) is
 * dropped because `withMetadata()` is never called; `autoOrient` bakes the orientation in.
 */
export async function ingestImage(
	bytes: Uint8Array,
	originalName: string
): Promise<{ assetId: string }> {
	if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new MediaError('too_large');
	const base = sharp(bytes, { autoOrient: true, failOn: 'warning', limitInputPixels: 50_000_000 });

	let blobs: BlobInput[];
	let width: number;
	let height: number;
	try {
		const meta = await base.metadata();
		({ width, height } = meta.autoOrient);
		blobs = [];
		for (const w of IMAGE_WIDTHS) {
			const resized = base.clone().resize({ width: w, withoutEnlargement: true });
			const [avif, webp] = await Promise.all([
				resized.clone().avif({ quality: 50, effort: 3 }).toBuffer({ resolveWithObject: true }),
				resized.clone().webp({ quality: 80 }).toBuffer({ resolveWithObject: true })
			]);
			blobs.push({ format: 'avif', width: avif.info.width, bytes: avif.data });
			blobs.push({ format: 'webp', width: webp.info.width, bytes: webp.data });
		}
	} catch {
		throw new MediaError('invalid_image');
	}

	return store({ kind: 'image', originalName, width, height }, blobs);
}

const PDF_MAGIC = Buffer.from('%PDF-', 'latin1');

/** Stores a PDF as one `pdf` blob, unprocessed. */
export async function ingestPdf(
	bytes: Uint8Array,
	originalName: string
): Promise<{ assetId: string; hash: string }> {
	if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new MediaError('too_large');
	const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (!buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) throw new MediaError('not_pdf');

	const { assetId } = await store({ kind: 'pdf', originalName, width: null, height: null }, [
		{ format: 'pdf', width: null, bytes: buffer }
	]);
	return { assetId, hash: hash('sha256', buffer, 'hex') };
}

/** Stores a rendered Open Graph PNG as one `png` blob of an `og` asset. */
export async function ingestOg(png: Uint8Array, name: string): Promise<{ assetId: string }> {
	const buffer = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
	const { width, height } = await sharp(buffer).metadata();
	return store({ kind: 'og', originalName: name, width, height }, [
		{ format: 'png', width, bytes: buffer }
	]);
}
