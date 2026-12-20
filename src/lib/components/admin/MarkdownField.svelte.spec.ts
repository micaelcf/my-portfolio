import { toast } from 'svelte-sonner';
import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
import MarkdownField from './MarkdownField.svelte';

vi.mock('svelte-sonner', () => ({
	toast: { error: vi.fn<() => void>(), warning: vi.fn<() => void>() }
}));
vi.mock('./translate.ts', () => ({ translateToPtBr: vi.fn<() => Promise<null>>() }));
vi.mock('#lib/remote/admin-content.remote.ts', () => ({
	resolveMedia: vi.fn<typeof resolveMedia>()
}));
vi.mock('#lib/remote/admin-media.remote.ts', () => ({
	listMedia: () => ({
		loading: false,
		error: undefined,
		current: [{ assetId: 'asset-1', originalName: 'shot.png', thumbSrc: null }]
	})
}));

afterEach(() => {
	vi.clearAllMocks();
});

describe('MarkdownField', () => {
	it('a failed image lookup toasts and leaves the text alone', async () => {
		vi.mocked(resolveMedia).mockRejectedValue(new Error('offline'));
		const value = $state({ en: 'Intro', 'pt-BR': '' });
		await render(MarkdownField, { props: { value, label: 'Body', path: 'body' } });

		await page.getByRole('button', { name: 'Insert image into Body (EN)' }).click();
		await page.getByRole('button', { name: 'Choose shot.png' }).click();

		await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
		await expect.element(page.getByLabelText('Body (EN)')).toHaveValue('Intro');
	});

	it('inserts a visual at the cursor of the locale being edited, as its own paragraph', async () => {
		const value = $state({ en: 'Untouched', 'pt-BR': 'Primeiro.\n\nSegundo.' });
		await render(MarkdownField, { props: { value, label: 'Body', path: 'body' } });

		await page.getByRole('tab', { name: /pt-BR/ }).click();
		const pt = page.getByLabelText('Body (pt-BR)');
		await userEvent.click(pt);
		(pt.element() as HTMLTextAreaElement).setSelectionRange(9, 9);
		await page.getByRole('button', { name: 'Visual' }).click();
		await page.getByRole('button', { name: 'Bar chart' }).click();

		const written = value['pt-BR'];
		expect(written.startsWith('Primeiro.\n\n```chart ')).toBe(true);
		expect(written.endsWith('```\n\nSegundo.')).toBe(true);
		expect(value.en).toBe('Untouched');
	});

	it('swapping the heading level of an empty heading line keeps the next paragraph apart', async () => {
		const value = $state({ en: 'Intro\n\n## \n\nParagraph', 'pt-BR': '' });
		await render(MarkdownField, { props: { value, label: 'Body', path: 'body' } });

		const en = page.getByLabelText('Body (EN)');
		await userEvent.click(en);
		(en.element() as HTMLTextAreaElement).setSelectionRange(10, 10);
		await page.getByRole('button', { name: 'Subheading' }).click();

		expect(value.en).toBe('Intro\n\n### \n\nParagraph');
		await vi.waitFor(() => expect((en.element() as HTMLTextAreaElement).selectionStart).toBe(11));
	});

	it('a visual inserted before indented code keeps the indentation', async () => {
		const value = $state({ en: 'Text\n\n    indented code', 'pt-BR': '' });
		await render(MarkdownField, { props: { value, label: 'Body', path: 'body' } });

		const en = page.getByLabelText('Body (EN)');
		await userEvent.click(en);
		(en.element() as HTMLTextAreaElement).setSelectionRange(6, 6);
		await page.getByRole('button', { name: 'Visual' }).click();
		await page.getByRole('button', { name: 'Bar chart' }).click();

		expect(value.en.endsWith('```\n\n    indented code')).toBe(true);
	});

	it('Escape closes the Visual menu', async () => {
		const value = $state({ en: '', 'pt-BR': '' });
		await render(MarkdownField, { props: { value, label: 'Body', path: 'body' } });

		await page.getByRole('button', { name: 'Visual' }).click();
		await expect.element(page.getByRole('button', { name: 'Bar chart' })).toBeVisible();
		await userEvent.keyboard('{Escape}');

		await expect.element(page.getByRole('button', { name: 'Bar chart' })).not.toBeInTheDocument();
	});
});
