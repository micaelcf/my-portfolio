import { error } from '@sveltejs/kit';
import type { Config } from '@sveltejs/adapter-vercel';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { mediaBlob } from '#lib/server/db/schema.ts';
import type { RequestHandler } from './$types';

/** Durable per-path edge storage: blobs are immutable, so the cache never expires. */
export const config: Config = { isr: { expiration: false } };

const FILE_RE = /^([0-9a-f]{64})\.(avif|webp|png|jpg|pdf)$/;

const BY_FORMAT = {
	avif: { ext: 'avif', type: 'image/avif' },
	webp: { ext: 'webp', type: 'image/webp' },
	png: { ext: 'png', type: 'image/png' },
	jpeg: { ext: 'jpg', type: 'image/jpeg' },
	pdf: { ext: 'pdf', type: 'application/pdf' }
} as const;

export const GET: RequestHandler = async ({ params }) => {
	const match = FILE_RE.exec(params.file);
	if (!match) error(404, 'Not found');
	const [, hash, ext] = match;

	// The only query in the app that reads `bytes`.
	const [blob] = await db
		.select({ bytes: mediaBlob.bytes, format: mediaBlob.format })
		.from(mediaBlob)
		.where(eq(mediaBlob.hash, hash));
	if (!blob || BY_FORMAT[blob.format].ext !== ext) error(404, 'Not found');

	const headers = new Headers({
		'content-type': BY_FORMAT[blob.format].type,
		'content-length': String(blob.bytes.byteLength),
		'cache-control': 'public, max-age=31536000, immutable',
		'x-content-type-options': 'nosniff'
	});
	if (blob.format === 'pdf') headers.set('content-disposition', 'inline');
	// postgres.js hands back a Buffer over an ArrayBuffer; send it without copying.
	return new Response(blob.bytes as Uint8Array<ArrayBuffer>, { headers });
};
