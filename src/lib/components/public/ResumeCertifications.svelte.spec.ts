import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { CertificationVM } from '#lib/content/view-models.ts';
import ResumeCertifications from './ResumeCertifications.svelte';

function cert(name: string, year: number): CertificationVM {
	return {
		issuer: 'LinkedIn Learning',
		name,
		issued: { iso: `${year}-07`, label: `Jul ${year}` },
		expires: null,
		credentialUrl: null
	};
}

// Years deliberately out of order (2018, 2025, 2021, …): sorting by date instead of keeping the
// admin order would reorder the names.
const certs = (n: number) =>
	Array.from({ length: n }, (_, i) => cert(`Course ${i + 1}`, 2018 + ((i * 7) % 8)));

describe('ResumeCertifications', () => {
	it('shows the first 5, in the admin order, and folds the rest behind a closed disclosure', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(18) });

		const names = [...container.querySelectorAll('h3')].map((h3) => h3.textContent);
		expect(names).toEqual(Array.from({ length: 18 }, (_, i) => `Course ${i + 1}`));
		await expect.element(page.getByText('Course 5', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Course 6', { exact: true })).not.toBeVisible();
		await expect.element(page.getByText('Show 13 more certifications')).toBeVisible();
		await expect.element(page.getByText('Show fewer certifications')).not.toBeVisible();
	});

	it('toggles from the keyboard and keeps focus on the toggle', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(7) });
		const details = container.querySelector('details');
		const summary = container.querySelector('summary');
		summary?.focus();

		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText('Course 7', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Show fewer certifications')).toBeVisible();
		expect(details?.open).toBe(true);
		expect(document.activeElement).toBe(summary);

		await userEvent.keyboard(' ');
		await expect.element(page.getByText('Course 7', { exact: true })).not.toBeVisible();
		await expect.element(page.getByText('Show 2 more certifications')).toBeVisible();
		expect(details?.open).toBe(false);
		expect(document.activeElement).toBe(summary);
	});

	it('renders no disclosure when every certification fits', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(5) });

		await expect.element(page.getByText('Course 5', { exact: true })).toBeVisible();
		expect(container.querySelector('[data-earlier-certifications]')).toBeNull();
	});

	// Browsers without `::details-content` (before late 2025) cannot unfold a closed disclosure
	// from print CSS: printing opens it, and closing the print dialog restores it.
	it('opens for printing and closes again after', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(7) });
		const details = container.querySelector('details');

		window.dispatchEvent(new Event('beforeprint'));
		await expect.poll(() => details?.open).toBe(true);
		window.dispatchEvent(new Event('afterprint'));
		await expect.poll(() => details?.open).toBe(false);

		// Opened by the visitor before printing: it stays open after.
		await page.getByText('Show 2 more certifications').click();
		await expect.poll(() => details?.open).toBe(true);
		window.dispatchEvent(new Event('beforeprint'));
		window.dispatchEvent(new Event('afterprint'));
		await expect.element(page.getByText('Course 7', { exact: true })).toBeVisible();
		expect(details?.open).toBe(true);
	});

	it('keeps folded certifications in the DOM (no-JS and crawlers)', async () => {
		const { container } = await render(ResumeCertifications, { items: certs(6) });

		expect(container.querySelector('details')?.textContent).toContain('Course 6');
	});
});
