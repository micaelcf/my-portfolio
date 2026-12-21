import { afterEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { loadLocale } from 'wuchale/load-utils';
import { localeParam } from '#lib/i18n/locale.ts';
import Page from './+page.svelte';

// The heading, the SEO title and description and the empty state are template copy, extracted by
// wuchale: pt-BR must render none of them in English.

const EN = {
	heading: 'Projects',
	title: 'Case studies · Alex Rivera',
	description:
		'Case studies of products I designed and built, from billing and reports to an AI review pipeline, each with the problem, my role and the outcome.',
	empty: 'No projects published yet.'
};
const PT = {
	heading: 'Projetos',
	title: 'Estudos de caso · Alex Rivera',
	description:
		'Estudos de caso de produtos que projetei e construí, de faturamento e relatórios a um pipeline de review com IA, com o problema, meu papel e o resultado.',
	empty: 'Nenhum projeto publicado ainda.'
};

afterEach(async () => {
	document.title = '';
	await loadLocale('en');
});

describe('/projects', () => {
	for (const [locale, copy] of [
		['en', EN],
		['pt-BR', PT]
	] as const) {
		it(`renders the heading, SEO copy and empty state in ${locale}`, async () => {
			await loadLocale(locale);
			const { container } = await render(Page, {
				props: {
					data: {
						locale,
						projects: [],
						authorName: 'Alex Rivera',
						ogImage: null,
						origin: 'https://example.com'
					},
					params: { lang: localeParam(locale) },
					form: undefined
				}
			});

			expect(container.querySelector('h1')?.textContent?.trim()).toBe(copy.heading);
			expect(container.querySelector('header p')?.textContent?.trim()).toBe(copy.description);
			expect(container.querySelector('header + p')?.textContent?.trim()).toBe(copy.empty);
			expect(document.title).toBe(copy.title);
			const description = document.head
				.querySelector('meta[name="description"]')
				?.getAttribute('content');
			expect(description).toBe(copy.description);
			// Search results show 120-160 characters of a description.
			expect(description?.length).toBeGreaterThanOrEqual(120);
			expect(description?.length).toBeLessThanOrEqual(160);
		});
	}
});
