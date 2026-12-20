import * as v from 'valibot';
import { DOWNSCALE_TYPES, MAX_FILE_BYTES, downscale } from '#lib/admin/downscale.ts';

export type UploadResult = { ok: true; assetId: string } | { ok: false; message: string };

/** Image types the library takes: the downscalable ones plus GIF, sent as is to keep its frames. */
export const IMAGE_ACCEPT = [...DOWNSCALE_TYPES, 'image/gif'].join(',');

/** `accept` for the library picker: the image types plus PDF. */
export const MEDIA_ACCEPT = `${IMAGE_ACCEPT},application/pdf`;

const LIMIT_MB = (MAX_FILE_BYTES / 1024 / 1024).toFixed(1);
const UNSUPPORTED =
	'Unsupported file type. Use JPEG, PNG, WebP, AVIF, GIF or PDF (export HEIC photos as JPEG).';

const created = v.object({ assetId: v.string() });
const failure = v.object({ message: v.string() });

/** EN message for a rejected upload, from the status and the `error(...)` message of the route. */
function rejection(status: number, code: string | undefined, file: File): string {
	const name = file.name;
	switch (status) {
		case 400:
			return 'No file was sent.';
		case 401:
			return 'Your session has expired. Sign in again.';
		case 413:
			if (code === 'too_long') {
				return `“${name}” has too many frames. Record a shorter or smaller clip (about 8 s at 1280 px).`;
			}
			return `“${name}” is too large; the limit is ${LIMIT_MB} MB.`;
		case 415:
			if (code === 'not_pdf') return `“${name}” is not a valid PDF.`;
			if (code === 'invalid_image') {
				return file.type === 'image/gif'
					? `“${name}” could not be decoded as a GIF. Export it again from the recorder and retry.`
					: `“${name}” could not be decoded as an image. Export it as JPEG and try again.`;
			}
			return UNSUPPORTED;
		default:
			return `Upload of “${name}” failed (HTTP ${status}).`;
	}
}

/**
 * True for an animated WebP: a RIFF/WEBP file whose extended header (`VP8X`) has the animation
 * flag. Only the first 21 bytes are read.
 */
export async function isAnimatedWebp(file: Blob): Promise<boolean> {
	const head = new Uint8Array(await file.slice(0, 21).arrayBuffer());
	const tag = (at: number) => String.fromCharCode(...head.subarray(at, at + 4));
	return (
		head.length === 21 &&
		tag(0) === 'RIFF' &&
		tag(8) === 'WEBP' &&
		tag(12) === 'VP8X' &&
		(head[20] & 0x02) !== 0
	);
}

/**
 * Client side of `POST /api/admin/media`: images go through `downscale` first; PDFs, GIFs and
 * animated WebPs are sent as they are (a canvas would keep one frame of an animation). Anything
 * over `MAX_FILE_BYTES` is refused here, before any request is made. Never rejects: every
 * failure, a dropped connection included, comes back as `{ ok: false, message }`.
 */
export async function uploadMedia(file: File): Promise<UploadResult> {
	let body: Blob;
	const asIs =
		file.type === 'application/pdf' ||
		file.type === 'image/gif' ||
		(file.type === 'image/webp' && (await isAnimatedWebp(file)));
	if (asIs) {
		body = file;
	} else if (DOWNSCALE_TYPES.includes(file.type)) {
		try {
			body = await downscale(file);
		} catch (e) {
			const tooLarge = e instanceof Error && e.message === 'too_large';
			return {
				ok: false,
				message: tooLarge
					? `“${file.name}” is still over ${LIMIT_MB} MB after downscaling. Export a smaller JPEG.`
					: `“${file.name}” could not be read as an image. Export it as JPEG and try again.`
			};
		}
	} else {
		return { ok: false, message: UNSUPPORTED };
	}

	if (body.size > MAX_FILE_BYTES) {
		return {
			ok: false,
			message: `“${file.name}” is ${(body.size / 1024 / 1024).toFixed(1)} MB; the limit is ${LIMIT_MB} MB.`
		};
	}

	const form = new FormData();
	form.set('file', body, file.name);
	try {
		const response = await fetch('/api/admin/media', {
			method: 'POST',
			body: form,
			headers: { accept: 'application/json' }
		});
		if (response.ok) {
			return { ok: true, assetId: v.parse(created, await response.json()).assetId };
		}
		const parsed = v.safeParse(failure, await response.json().catch(() => null));
		return {
			ok: false,
			message: rejection(response.status, parsed.success ? parsed.output.message : undefined, file)
		};
	} catch {
		return {
			ok: false,
			message: `Upload of “${file.name}” failed: the server could not be reached. Check your connection and try again.`
		};
	}
}
