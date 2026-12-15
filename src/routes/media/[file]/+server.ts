import { error } from '@sveltejs/kit';
import type { Config } from '@sveltejs/adapter-vercel';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { mediaBlob, mediaBytes } from '#lib/server/db/schema.ts';
import { MEDIA_FORMATS } from '#lib/server/media/formats.ts';
import type { RequestHandler } from './$types';

/**
 * Durable per-path edge storage: blobs are immutable, so the cache never expires. Deleting the
 * last asset of a blob revalidates its path, which then caches the 404 (`deleteAsset`).
 */
export const config: Config = { isr: { expiration: false } };

const FILE_RE = /^([0-9a-f]{64})\.(avif|webp|png|jpg|pdf)$/;

export const GET: RequestHandler = async ({ params }) => {
	const match = FILE_RE.exec(params.file);
	if (!match) error(404, 'Not found');
	const [, hash, ext] = match;

	// The only query in the app that reads `bytes`.
	const [blob] = await db
		.select({ bytes: mediaBytes.bytes, format: mediaBlob.format })
		.from(mediaBytes)
		.innerJoin(mediaBlob, eq(mediaBlob.hash, mediaBytes.hash))
		.where(eq(mediaBytes.hash, hash))
		.limit(1);
	if (!blob || MEDIA_FORMATS[blob.format].ext !== ext) error(404, 'Not found');

	const headers = new Headers({
		'content-type': MEDIA_FORMATS[blob.format].type,
		'content-length': String(blob.bytes.byteLength),
		'cache-control': 'public, max-age=31536000, immutable',
		'x-content-type-options': 'nosniff'
	});
	if (blob.format === 'pdf') headers.set('content-disposition', 'inline');
	// postgres.js hands back a Buffer over an ArrayBuffer; send it without copying.
	return new Response(blob.bytes as Uint8Array<ArrayBuffer>, { headers });
};
