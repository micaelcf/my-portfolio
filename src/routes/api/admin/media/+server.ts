import { error, json } from '@sveltejs/kit';
import type { Config } from '@sveltejs/adapter-vercel';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { ingestImage, ingestPdf, MAX_UPLOAD_BYTES, MediaError } from '#lib/server/media/ingest.ts';
import type { Ingested } from '#lib/server/media/ingest.ts';
import { revalidate } from '#lib/server/revalidate.ts';
import type { RequestHandler } from './$types';

/** libvips runs single-threaded on 1 vCPU; three AVIF + WebP widths take a few seconds. */
export const config: Config = { maxDuration: 60 };

const IMAGE_TYPES: Record<string, true> = {
	'image/jpeg': true,
	'image/png': true,
	'image/webp': true,
	'image/avif': true,
	'image/gif': true
};

const STATUS_BY_CODE = { too_large: 413, too_long: 413, not_pdf: 415, invalid_image: 415 } as const;

/**
 * Multipart upload with one `file` field. Images become AVIF/WebP variants (animated ones,
 * animated WebP), PDFs one blob. Paths
 * of newly stored bytes are revalidated: bytes deleted earlier left a cached 404 at their path.
 * A failure is kept for `revalidateAll` (dashboard), so the upload still succeeds.
 */
export const POST: RequestHandler = async ({ request }) => {
	requireOwner();

	const length = Number(request.headers.get('content-length'));
	if (length > MAX_UPLOAD_BYTES) error(413, 'File too large');

	const file = (await request.formData()).get('file');
	if (!(file instanceof File)) error(400, 'Missing file');
	if (file.size > MAX_UPLOAD_BYTES) error(413, 'File too large');

	const ingest =
		file.type === 'application/pdf'
			? ingestPdf
			: Object.hasOwn(IMAGE_TYPES, file.type)
				? ingestImage
				: null;
	if (!ingest) error(415, 'Unsupported file type');

	let ingested: Ingested;
	try {
		ingested = await ingest(await file.bytes(), file.name);
	} catch (e) {
		if (e instanceof MediaError) error(STATUS_BY_CODE[e.code], e.code);
		throw e;
	}
	if (ingested.created.length > 0) await revalidate(ingested.created);
	return json({ assetId: ingested.assetId });
};
