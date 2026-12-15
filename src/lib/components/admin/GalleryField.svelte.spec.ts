import { page } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { MediaRef } from '#lib/content/docs.ts';
import GalleryField from './GalleryField.svelte';
import { translateToPtBr } from './translate.ts';

vi.mock('svelte-sonner', () => ({
	toast: { error: vi.fn<() => void>(), warning: vi.fn<() => void>() }
}));
vi.mock('./translate.ts', () => ({ translateToPtBr: vi.fn<typeof translateToPtBr>() }));
vi.mock('#lib/remote/admin-content.remote.ts', () => ({
	resolveMedia: () => ({ current: {} })
}));
vi.mock('#lib/remote/admin-media.remote.ts', () => ({ listMedia: () => null }));

/** Two images in deep state, bound like the project editor binds `doc.gallery`. */
function renderGallery() {
	const doc = $state<{ gallery: MediaRef[] }>({
		gallery: [
			{ assetId: 'asset-1', alt: { en: 'First', 'pt-BR': '' } },
			{ assetId: 'asset-2', alt: { en: 'Second', 'pt-BR': '' } }
		]
	});
	return render(GalleryField, {
		props: {
			get value() {
				return doc.gallery;
			},
			set value(next) {
				doc.gallery = next;
			},
			path: 'gallery'
		}
	});
}

function pendingTranslation() {
	const { promise, resolve } = Promise.withResolvers<string | null>();
	vi.mocked(translateToPtBr).mockImplementation(() => promise);
	return resolve;
}

afterEach(() => {
	vi.clearAllMocks();
});

describe('GalleryField rows', () => {
	it('removing a row whose alt text is being translated leaves the next row untouched', async () => {
		const resolve = pendingTranslation();
		await renderGallery();

		await page.getByRole('button', { name: 'Translate Image 1 alt text to pt-BR' }).click();
		await page.getByRole('button', { name: 'Remove image 1' }).click();

		// The surviving row is the second image, now first: not translating, its own text.
		const translate = page.getByRole('button', { name: 'Translate Image 1 alt text to pt-BR' });
		await expect.element(translate).toHaveTextContent('Translate to pt-BR');
		await expect.element(translate).toBeEnabled();
		await expect.element(page.getByLabelText('Image 1 alt text (EN)')).toHaveValue('Second');

		resolve('Primeira');
		await expect.element(translate).toBeEnabled();
		await expect.element(page.getByLabelText('Image 1 alt text (pt-BR)')).toHaveValue('');
	});

	it('a translation follows its image when the image is moved', async () => {
		const resolve = pendingTranslation();
		await renderGallery();

		await page.getByRole('button', { name: 'Translate Image 1 alt text to pt-BR' }).click();
		await page.getByRole('button', { name: 'Move image 1 down' }).click();

		await expect
			.element(page.getByRole('button', { name: 'Translate Image 2 alt text to pt-BR' }))
			.toHaveTextContent('Translating…');
		resolve('Primeira');

		await expect.element(page.getByLabelText('Image 2 alt text (pt-BR)')).toHaveValue('Primeira');
		await expect.element(page.getByLabelText('Image 2 alt text (EN)')).toHaveValue('First');
		await expect.element(page.getByLabelText('Image 1 alt text (pt-BR)')).toHaveValue('');
	});
});
