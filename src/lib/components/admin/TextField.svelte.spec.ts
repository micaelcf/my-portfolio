import { page } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import TextField from './TextField.svelte';

describe('TextField', () => {
	it("keeps the caller's aria-describedby next to its own hint", async () => {
		const extra = document.createElement('p');
		extra.id = 'slug-rules';
		extra.textContent = 'Must be unique.';
		document.body.append(extra);

		await render(TextField, {
			props: {
				value: '',
				label: 'Slug',
				id: 'field-slug',
				hint: 'Lowercase words joined by hyphens.',
				'aria-describedby': 'slug-rules'
			}
		});

		const input = page.getByLabelText('Slug');
		await expect.element(input).toHaveAttribute('aria-describedby', 'slug-rules field-slug-hint');
		await expect
			.element(input)
			.toHaveAccessibleDescription('Must be unique. Lowercase words joined by hyphens.');
		extra.remove();
	});

	it("passes the caller's aria-describedby through when there is no hint", async () => {
		await render(TextField, {
			props: { value: '', label: 'Issuer', id: 'field-issuer', 'aria-describedby': 'issuer-note' }
		});

		await expect
			.element(page.getByLabelText('Issuer'))
			.toHaveAttribute('aria-describedby', 'issuer-note');
	});
});
