import { afterEach, describe, expect, it } from 'vite-plus/test';
import { cleanup, render } from 'vitest-browser-svelte';
import { loadLocale } from 'wuchale/load-utils';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { toProjectPageVM, type ProjectPageVM } from '#lib/content/view-models.ts';
import type { Locale } from '#lib/i18n/locale.ts';
import { localeParam } from '#lib/i18n/locale.ts';
import Page from './+page.svelte';

const AUTHOR = 'Alex Rivera';

async function renderStudy(
	locale: Locale,
	edit: (vm: ProjectPageVM) => ProjectPageVM = (vm) => vm
) {
	const vm = toProjectPageVM(
		fixtureDoc('project'),
		locale,
		() => null,
		null,
		undefined,
		new Date('2026-12-01T12:00:00Z')
	);
	return await render(Page, {
		props: {
			data: {
				locale,
				vm: edit(vm),
				related: [{ slug: 'other', title: 'Other study', pitch: 'Other pitch.' }],
				authorName: AUTHOR,
				ogImage: null,
				origin: 'https://example.com'
			},
			params: { lang: localeParam(locale), slug: vm.slug },
			form: undefined
		}
	});
}

afterEach(async () => {
	document.title = '';
	await loadLocale('en');
});

describe('/projects/[slug]', () => {
	it('names the author in the title when it fits 60 characters, else keeps the bare title', async () => {
		await renderStudy('en');
		expect(document.title).toBe(`Edge DNS console · ${AUTHOR}`);

		const long = 'A case study title long enough to push the name out';
		cleanup();
		await renderStudy('en', (vm) => ({ ...vm, title: long }));
		expect(document.title).toBe(long);

		cleanup();
		await renderStudy('en', (vm) => ({ ...vm, metaTitle: 'Override', metaDescription: 'Desc.' }));
		expect(document.title).toBe('Override');
		expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
			'Desc.'
		);
	});

	it('shows the byline, related studies and the next step, linked per locale', async () => {
		await loadLocale('pt-BR');
		const { container } = await renderStudy('pt-BR');

		const byline = container.querySelector('[data-byline]');
		expect(byline?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			`Por ${AUTHOR} · Atualizado em dezembro de 2026`
		);
		expect(byline?.querySelector('a')?.getAttribute('href')).toBe('/pt/resume');
		expect(byline?.querySelector('time')?.getAttribute('datetime')).toBe(
			'2026-12-01T12:00:00.000Z'
		);

		const related = container.querySelector('[data-related]');
		expect(related?.querySelector('h2')?.textContent?.trim()).toBe('Estudos de caso relacionados');
		expect(related?.querySelector('a')?.getAttribute('href')).toBe('/pt/projects/other');

		const hrefs = [...container.querySelectorAll('[data-next-step] a')].map((a) =>
			a.getAttribute('href')
		);
		expect(hrefs).toEqual(['/pt/resume', '/pt#contact']);
		expect(
			document.head
				.querySelector('link[rel="alternate"][type="text/markdown"]')
				?.getAttribute('href')
		).toBe('https://example.com/pt/projects/edge-dns-console.md');
	});

	it('leaves the update date out when the entry has none', async () => {
		const { container } = await renderStudy('en', (vm) => ({ ...vm, updatedAt: null }));
		expect(container.querySelector('[data-byline]')?.textContent).not.toContain('Updated');
		expect(container.querySelector('[data-byline] time')).toBeNull();
	});
});
