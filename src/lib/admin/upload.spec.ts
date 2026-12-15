import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { uploadMedia } from './upload.ts';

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
