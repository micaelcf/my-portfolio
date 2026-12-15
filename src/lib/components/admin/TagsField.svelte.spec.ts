import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import TagsField from './TagsField.svelte';

describe('TagsField', () => {
	it('keeps one of each item, first spelling wins, ignoring case and blanks', async () => {
		await render(TagsField, { props: { value: [], label: 'Skills', id: 'field-skills' } });
		const input = page.getByLabelText('Skills');

		await userEvent.fill(input, 'Svelte, CSS,  svelte , , CSS, Go');
		await userEvent.tab();

		await expect.element(input).toHaveValue('Svelte, CSS, Go');
	});
});
