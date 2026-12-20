import { toast } from 'svelte-sonner';
import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import LocalizedField from './LocalizedField.svelte';
import { translateToPtBr } from './translate.ts';

vi.mock('svelte-sonner', () => ({
	toast: { error: vi.fn<() => void>(), warning: vi.fn<() => void>() }
}));
vi.mock('./translate.ts', () => ({ translateToPtBr: vi.fn<typeof translateToPtBr>() }));

/** A translation the test settles by hand, to edit the field while it is in flight. */
function pendingTranslation() {
	const { promise, resolve } = Promise.withResolvers<string | null>();
	vi.mocked(translateToPtBr).mockImplementation(() => promise);
	return resolve;
}

/** The value is deep state, as an editor's `doc` is, so writes into it re-render the field. */
function renderTitle() {
	const value = $state({ en: 'Hello', 'pt-BR': '' });
	return render(LocalizedField, { props: { value, label: 'Title', path: 'title' } });
}

const pt = () => page.getByLabelText('Title (pt-BR)');
const translateButton = () => page.getByRole('button', { name: 'Translate Title to pt-BR' });

afterEach(() => {
	vi.clearAllMocks();
});

describe('LocalizedField translate', () => {
	it('writes the translation into pt-BR', async () => {
		const resolve = pendingTranslation();
		await renderTitle();

		await translateButton().click();
		resolve('Olá');

		await expect.element(pt()).toHaveValue('Olá');
		expect(translateToPtBr).toHaveBeenCalledWith('Hello', 'plain');
	});

	it('keeps a pt-BR edit typed while the translation was pending', async () => {
		const resolve = pendingTranslation();
		await renderTitle();

		await translateButton().click();
		await userEvent.fill(pt(), 'Oi, escrito à mão');
		resolve('Olá');

		await expect.element(translateButton()).toHaveTextContent('Translate to pt-BR');
		await expect.element(pt()).toHaveValue('Oi, escrito à mão');
		expect(toast.warning).toHaveBeenCalledOnce();
	});

	it('drops the translation of an EN text that changed while it was pending', async () => {
		const resolve = pendingTranslation();
		await renderTitle();

		await translateButton().click();
		await userEvent.fill(page.getByLabelText('Title (EN)'), 'Goodbye');
		resolve('Olá');

		await expect.element(translateButton()).toHaveTextContent('Translate to pt-BR');
		await expect.element(pt()).toHaveValue('');
		expect(toast.warning).toHaveBeenCalledOnce();
	});
});
