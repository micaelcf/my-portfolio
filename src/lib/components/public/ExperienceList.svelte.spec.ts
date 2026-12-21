import { page } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { ExperienceVM } from '#lib/content/view-models.ts';
import ExperienceList from './ExperienceList.svelte';

function role(company: string): ExperienceVM {
	return {
		company,
		logo: null,
		title: 'Engineer',
		period: { start: { iso: '2024-01', label: 'Jan 2024' }, end: null },
		location: 'Belém, Brazil',
		workMode: 'remote',
		summary: `Summary at ${company}.`,
		highlights: [],
		stack: [],
		caseStudies: []
	};
}

const roles = (n: number) => Array.from({ length: n }, (_, i) => role(`Company ${i + 1}`));

describe('ExperienceList', () => {
	it('shows the 5 most recent roles and folds the rest behind a closed disclosure', async () => {
		await render(ExperienceList, { experiences: roles(8), locale: 'en' });

		await expect.element(page.getByText('Company 5')).toBeVisible();
		await expect.element(page.getByText('Company 6')).not.toBeVisible();
		await expect.element(page.getByText('Show 3 earlier roles')).toBeVisible();
		await expect.element(page.getByText('Hide earlier roles')).not.toBeVisible();
	});

	it('opens to reveal every earlier role, then closes again', async () => {
		await render(ExperienceList, { experiences: roles(7), locale: 'en' });
		const toggle = page.getByText('Show 2 earlier roles');

		await toggle.click();
		await expect.element(page.getByText('Company 6')).toBeVisible();
		await expect.element(page.getByText('Company 7')).toBeVisible();
		await expect.element(page.getByText('Hide earlier roles')).toBeVisible();

		await page.getByText('Hide earlier roles').click();
		await expect.element(page.getByText('Company 7')).not.toBeVisible();
		await expect.element(page.getByText('Show 2 earlier roles')).toBeVisible();
	});

	it('renders no disclosure when every role fits', async () => {
		const { container } = await render(ExperienceList, { experiences: roles(5), locale: 'en' });

		await expect.element(page.getByText('Company 5')).toBeVisible();
		expect(container.querySelector('[data-earlier-roles]')).toBeNull();
	});

	it('keeps folded roles in the DOM (no-JS and crawlers)', async () => {
		const { container } = await render(ExperienceList, { experiences: roles(6), locale: 'en' });

		expect(container.querySelector('details')?.textContent).toContain('Company 6');
	});
});
