/** Server-side upload cap (`content-length`), mirrored from `MAX_UPLOAD_BYTES` in ingest.ts. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

/** Room for the multipart framing around the file, so the request body stays within the cap. */
export const MAX_FILE_BYTES = MAX_BODY_BYTES - 64 * 1024;

export const DOWNSCALE_TYPES: readonly string[] = [
	'image/jpeg',
	'image/png',
	'image/webp',
	'image/avif'
];

/** The bitmap scaled to fit `maxEdge` (never up, never below 1 px a side), drawn on a canvas. */
async function draw(bitmap: ImageBitmap, maxEdge: number): Promise<OffscreenCanvas> {
	const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
	const width = Math.max(1, Math.round(bitmap.width * scale));
	const height = Math.max(1, Math.round(bitmap.height * scale));
	const resized = await createImageBitmap(bitmap, {
		resizeWidth: width,
		resizeHeight: height,
		resizeQuality: 'high'
	});
	try {
		const canvas = new OffscreenCanvas(width, height);
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('canvas_unavailable');
		ctx.drawImage(resized, 0, 0);
		return canvas;
	} finally {
		resized.close();
	}
}

/** True when any pixel of the canvas is not fully opaque. */
function hasAlpha(canvas: OffscreenCanvas): boolean {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('canvas_unavailable');
	const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
	for (let i = 3; i < data.length; i += 4) {
		if (data[i] < 255) return true;
	}
	return false;
}

/**
 * Shrinks an image before upload so the long edge is ≤ `maxEdge` and the body fits the
 * server cap. A file already within both limits is returned untouched: the server re-encodes
 * and strips metadata anyway. Opaque images become JPEG; transparent ones become WebP (or the
 * PNG Safari encodes instead), which keep the alpha channel.
 * Throws `unsupported_type` for non-image input and `too_large` when no attempt fits.
 */
export async function downscale(file: File, maxEdge = 2560): Promise<Blob> {
	if (!DOWNSCALE_TYPES.includes(file.type)) throw new Error('unsupported_type');

	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		const longEdge = Math.max(bitmap.width, bitmap.height);
		if (longEdge <= maxEdge && file.size <= MAX_FILE_BYTES) return file;

		let canvas: OffscreenCanvas | null = null;
		let drawnEdge = 0;
		let alpha: boolean | undefined;
		for (const [edge, quality] of [
			[maxEdge, 0.9],
			[maxEdge, 0.8],
			[Math.min(maxEdge, 2048), 0.8]
		]) {
			if (!canvas || edge !== drawnEdge) {
				canvas = await draw(bitmap, edge);
				drawnEdge = edge;
				alpha ??= file.type !== 'image/jpeg' && hasAlpha(canvas);
			}
			// JPEG intermediate when opaque: Safari silently encodes a requested WebP as PNG.
			const type = alpha ? 'image/webp' : 'image/jpeg';
			const blob = await canvas.convertToBlob({ type, quality });
			if (blob.size <= MAX_FILE_BYTES) return blob;
		}
		throw new Error('too_large');
	} finally {
		bitmap.close();
	}
}
