import { page } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import ExperienceItem from './ExperienceItem.svelte';
import ProjectCard from './ProjectCard.svelte';

// Content saved before the editor deduplicated its tags may hold the same tech twice.
const stack = ['Svelte', 'Postgres', 'Svelte'];
const period = { start: { iso: '2024-01', label: 'Jan 2024' }, end: null };

describe('stack chips', () => {
	it('an experience renders a tech listed twice instead of crashing', async () => {
		await render(ExperienceItem, {
			props: {
				vm: {
					company: 'Acme',
					logo: null,
					title: 'Engineer',
					period,
					location: 'Belém, Brazil',
					workMode: 'remote',
					summary: 'Summary.',
					highlights: [],
					stack,
					caseStudies: []
				},
				locale: 'en'
			}
		});

		await expect.element(page.getByText('Postgres', { exact: true })).toBeInTheDocument();
		expect(page.getByText('Svelte', { exact: true }).elements()).toHaveLength(2);
	});

	it('a project card renders a tech listed twice instead of crashing', async () => {
		await render(ProjectCard, {
			props: {
				locale: 'en',
				vm: {
					slug: 'acme',
					title: 'Acme portal',
					pitch: 'Pitch.',
					role: 'Lead',
					period,
					stack,
					confidential: false,
					company: null,
					cover: null,
					links: { live: null, repo: null }
				}
			}
		});

		await expect.element(page.getByText('Postgres', { exact: true })).toBeInTheDocument();
		expect(page.getByText('Svelte', { exact: true }).elements()).toHaveLength(2);
	});
});
