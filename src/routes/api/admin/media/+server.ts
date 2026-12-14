import { error, json } from '@sveltejs/kit';
import type { Config } from '@sveltejs/adapter-vercel';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { ingestImage, ingestPdf, MAX_UPLOAD_BYTES, MediaError } from '#lib/server/media/ingest.ts';
import type { RequestHandler } from './$types';

/** libvips runs single-threaded on 1 vCPU; three AVIF + WebP widths take a few seconds. */
export const config: Config = { maxDuration: 60 };

const IMAGE_TYPES: Record<string, true> = {
	'image/jpeg': true,
	'image/png': true,
	'image/webp': true,
	'image/avif': true
};

const STATUS_BY_CODE = { too_large: 413, not_pdf: 415, invalid_image: 415 } as const;

/** Multipart upload with one `file` field. Images become AVIF/WebP variants, PDFs one blob. */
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

	try {
		const { assetId } = await ingest(await file.bytes(), file.name);
		return json({ assetId });
	} catch (e) {
		if (e instanceof MediaError) error(STATUS_BY_CODE[e.code], e.code);
		throw e;
	}
};
