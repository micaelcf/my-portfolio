import type { mediaFormat } from '#lib/server/db/schema.ts';

type MediaFormat = (typeof mediaFormat.enumValues)[number];

/** URL extension and content type per stored format: a blob is served at `/media/<hash>.<ext>`. */
export const MEDIA_FORMATS = {
	avif: { ext: 'avif', type: 'image/avif' },
	webp: { ext: 'webp', type: 'image/webp' },
	png: { ext: 'png', type: 'image/png' },
	jpeg: { ext: 'jpg', type: 'image/jpeg' },
	pdf: { ext: 'pdf', type: 'application/pdf' }
} as const satisfies Record<MediaFormat, { ext: string; type: string }>;
