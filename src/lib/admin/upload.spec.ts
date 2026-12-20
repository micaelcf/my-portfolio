import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { isAnimatedWebp, uploadMedia } from './upload.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

const pdf = () => new File(['%PDF-1.7\n'], 'cv.pdf', { type: 'application/pdf' });

describe('uploadMedia', () => {
	it('returns an error result when the request never reaches the server', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
		);

		expect(await uploadMedia(pdf())).toEqual({
			ok: false,
			message:
				'Upload of “cv.pdf” failed: the server could not be reached. Check your connection and try again.'
		});
	});

	it('sends a GIF as it is, so its frames survive', async () => {
		const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
			Promise.resolve(Response.json({ assetId: 'a1' }))
		);
		vi.stubGlobal('fetch', fetch);
		const gif = new File([new Uint8Array(64)], 'rec.gif', { type: 'image/gif' });

		const result = await uploadMedia(gif);

		// FormData wraps the same bytes in a new File: compare what reached the request.
		const sent = (fetch.mock.calls[0][1].body as FormData).get('file') as File;
		expect(result.ok).toBe(true);
		expect(new Uint8Array(await sent.arrayBuffer())).toEqual(new Uint8Array(64));
		expect(sent.type).toBe('image/gif');
	});

	it('refuses a GIF over the limit before any request', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		vi.stubGlobal('fetch', fetch);
		const big = new File([new Uint8Array(5 * 1024 * 1024)], 'long.gif', { type: 'image/gif' });

		const result = await uploadMedia(big);

		expect(result).toMatchObject({ ok: false });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('explains a recording with too many frames', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(Response.json({ message: 'too_long' }, { status: 413 })))
		);
		const gif = new File([new Uint8Array(64)], 'rec.gif', { type: 'image/gif' });

		expect(await uploadMedia(gif)).toEqual({
			ok: false,
			message:
				'“rec.gif” has too many frames. Record a shorter or smaller clip (about 8 s at 1280 px).'
		});
	});

	it('maps a rejected upload to its message', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(Response.json({ message: 'not_pdf' }, { status: 415 })))
		);

		expect(await uploadMedia(pdf())).toEqual({
			ok: false,
			message: '“cv.pdf” is not a valid PDF.'
		});
	});
});

describe('isAnimatedWebp', () => {
	const webp = (chunk: string, flags = 0) => {
		const bytes = new Uint8Array(30);
		const ascii = new TextEncoder();
		bytes.set(ascii.encode('RIFF'), 0);
		bytes.set(ascii.encode('WEBP'), 8);
		bytes.set(ascii.encode(chunk), 12);
		bytes[20] = flags;
		return new Blob([bytes]);
	};

	it('reads the animation flag of the extended header', async () => {
		expect(await isAnimatedWebp(webp('VP8X', 0x02))).toBe(true);
		expect(await isAnimatedWebp(webp('VP8X', 0x10))).toBe(false);
	});

	it('a simple lossy WebP, or a file too short to tell, is not animated', async () => {
		expect(await isAnimatedWebp(webp('VP8 '))).toBe(false);
		expect(await isAnimatedWebp(new Blob([new Uint8Array(8)]))).toBe(false);
	});
});
