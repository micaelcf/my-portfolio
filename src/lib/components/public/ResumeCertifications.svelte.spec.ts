import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { CertificationVM } from '#lib/content/view-models.ts';
import ResumeCertifications from './ResumeCertifications.svelte';

function cert(name: string): CertificationVM {
	return {
		issuer: 'LinkedIn Learning',
		name,
		issued: { iso: '2025-07', label: 'Jul 2025' },
		expires: null,
		credentialUrl: null
	};
}

const certs = (n: number) => Array.from({ length: n }, (_, i) => cert(`Course ${i + 1}`));

describe('ResumeCertifications', () => {
	it('shows the 5 most recent and folds the rest behind a closed disclosure', async () => {
		await render(ResumeCertifications, { items: certs(18) });

		await expect.element(page.getByText('Course 5', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Course 6', { exact: true })).not.toBeVisible();
		await expect.element(page.getByText('Show 13 earlier certifications')).toBeVisible();
		await expect.element(page.getByText('Hide earlier certifications')).not.toBeVisible();
	});

	it('toggles from the keyboard and keeps focus on the toggle', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(7) });
		const details = container.querySelector('details');
		const summary = container.querySelector('summary');
		summary?.focus();

		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText('Course 7', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Hide earlier certifications')).toBeVisible();
		expect(details?.open).toBe(true);
		expect(document.activeElement).toBe(summary);

		await userEvent.keyboard(' ');
		await expect.element(page.getByText('Course 7', { exact: true })).not.toBeVisible();
		await expect.element(page.getByText('Show 2 earlier certifications')).toBeVisible();
		expect(details?.open).toBe(false);
		expect(document.activeElement).toBe(summary);
	});

	it('renders no disclosure when every certification fits', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(5) });

		await expect.element(page.getByText('Course 5', { exact: true })).toBeVisible();
		expect(container.querySelector('[data-earlier-certifications]')).toBeNull();
	});

	it('keeps folded certifications in the DOM (no-JS and crawlers)', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(6) });

		expect(container.querySelector('details')?.textContent).toContain('Course 6');
	});
});
