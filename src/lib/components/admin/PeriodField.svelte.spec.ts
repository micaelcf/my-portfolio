import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { Period } from '#lib/content/docs.ts';
import PeriodField from './PeriodField.svelte';

describe('PeriodField', () => {
	it('flags an end month earlier than the start, and clears it once the order is right', async () => {
		// The editors bind a `$state` doc; the field mutates it in place.
		const value: Period = $state({ start: '2024-05', end: '2024-06' });
		await render(PeriodField, { props: { value, path: 'period' } });
		const end = page.getByLabelText('End');
		const error = page.getByText('End is before start');

		await expect.element(end).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(error).not.toBeInTheDocument();

		await userEvent.fill(end, '2024-04');
		await expect.element(end).toHaveAttribute('aria-invalid', 'true');
		await expect.element(error).toBeVisible();
		await expect.element(page.getByRole('alert')).toHaveTextContent('End is before start');

		await userEvent.fill(page.getByLabelText('Start'), '2024-03');
		await expect.element(end).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(error).not.toBeInTheDocument();
	});

	it('never flags an ongoing period', async () => {
		const value: Period = $state({ start: '2024-05', end: null });
		await render(PeriodField, { props: { value, path: 'period' } });

		await expect.element(page.getByLabelText('Present')).toBeChecked();
		await expect.element(page.getByText('End is before start')).not.toBeInTheDocument();
	});
});
