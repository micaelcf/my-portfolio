import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emptyDoc } from '#lib/content/docs.ts';
import CertificationEditor from './CertificationEditor.svelte';

vi.mock('svelte-sonner', () => ({
	toast: { error: vi.fn<() => void>(), warning: vi.fn<() => void>(), success: vi.fn<() => void>() }
}));
vi.mock('#lib/remote/admin-content.remote.ts', () => ({
	resolveMedia: () => ({ current: {} }),
	saveEntry: vi.fn<() => void>(),
	publishEntry: vi.fn<() => void>(),
	unpublishEntry: vi.fn<() => void>(),
	discardEntry: vi.fn<() => void>()
}));

describe('CertificationEditor', () => {
	it('flags an expiry earlier than the issue month, as the publish gate does', async () => {
		const draft = { ...emptyDoc('certification'), issuedAt: '2024-05' };
		await render(CertificationEditor, {
			props: { entry: { id: 'c1', kind: 'certification', draft, published: null, featured: false } }
		});
		const expires = page.getByLabelText('Expires');
		const error = page.getByText('Expires before it was issued');

		await userEvent.fill(expires, '2024-04');
		await expect.element(expires).toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByRole('alert')).toHaveTextContent('Expires before it was issued');
		// The error joins the field's own hint as its description; neither replaces the other.
		await expect
			.element(expires)
			.toHaveAccessibleDescription(
				'Expires before it was issued Leave empty if it does not expire.'
			);

		await userEvent.fill(expires, '2026-05');
		await expect.element(expires).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(error).not.toBeInTheDocument();
		await expect.element(expires).toHaveAccessibleDescription('Leave empty if it does not expire.');
	});

	it('never flags a certification that does not expire', async () => {
		const draft = { ...emptyDoc('certification'), issuedAt: '2024-05' };
		await render(CertificationEditor, {
			props: { entry: { id: 'c1', kind: 'certification', draft, published: null, featured: false } }
		});

		await expect.element(page.getByLabelText('Expires')).toHaveValue('');
		await expect.element(page.getByText('Expires before it was issued')).not.toBeInTheDocument();
	});
});
