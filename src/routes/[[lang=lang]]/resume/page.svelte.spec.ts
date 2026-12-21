import { afterEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { loadLocale } from 'wuchale/load-utils';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { toResumeVM } from '#lib/content/view-models.ts';
import type { Locale } from '#lib/i18n/locale.ts';
import { localeParam } from '#lib/i18n/locale.ts';
import Page from './+page.svelte';

// Every label of the page is template copy, extracted by wuchale: pt-BR must render none of the
// English labels, including "Present" for an ongoing period and the PDF download label.

async function renderResume(locale: Locale) {
	const vm = toResumeVM(
		{
			profile: fixtureDoc('profile'),
			experiences: [fixtureDoc('experience')], // `period.end: null`
			education: [fixtureDoc('education')],
			certifications: [fixtureDoc('certification')],
			skills: [fixtureDoc('skill_group')],
			resumeLocales: ['en', 'pt-BR']
		},
		locale,
		() => null
	);
	return await render(Page, {
		props: {
			data: { locale, vm, ogImage: null, origin: 'https://example.com' },
			params: { lang: localeParam(locale) },
			form: undefined
		}
	});
}

/** The meta description, within the 120-160 characters a search result shows. */
function expectDescription(expected: string) {
	const description = document.head
		.querySelector('meta[name="description"]')
		?.getAttribute('content');
	expect(description).toBe(expected);
	expect(expected.length).toBeGreaterThanOrEqual(120);
	expect(expected.length).toBeLessThanOrEqual(160);
}

afterEach(async () => {
	document.title = '';
	await loadLocale('en');
});

describe('/resume', () => {
	it('renders its labels in English at /resume', async () => {
		const { container } = await renderResume('en');
		const text = container.textContent ?? '';
		for (const label of ['Download PDF', 'Experience', 'Education', 'Certifications', 'Skills']) {
			expect(text).toContain(label);
		}
		expect(
			container.querySelector('[data-resume-section="experience"] time + span')?.textContent
		).toBe('Present');
		expect(document.title).toBe('Résumé · Alex Rivera · Senior software engineer');
		expectDescription(
			'Résumé of Alex Rivera, senior full-stack engineer in São Paulo, Brazil: each role with the case studies built in it, plus education, certifications and skills.'
		);
	});

	it('renders every label in pt-BR at /pt/resume', async () => {
		await loadLocale('pt-BR');
		const { container } = await renderResume('pt-BR');
		const text = container.textContent ?? '';
		for (const label of ['Baixar PDF', 'Experiência', 'Formação', 'Certificações', 'Habilidades']) {
			expect(text).toContain(label);
		}
		for (const label of ['Download PDF', 'Experience', 'Education', 'Certifications', 'Skills']) {
			expect(text).not.toContain(label);
		}
		expect(
			container.querySelector('[data-resume-section="experience"] time + span')?.textContent
		).toBe('Atual');
		expect(document.title).toBe('Currículo · Alex Rivera · Engenheiro de software sênior');
		expectDescription(
			'Currículo de Alex Rivera, engenheiro full-stack sênior em São Paulo, Brasil: cada cargo com seus estudos de caso, mais formação, certificações e habilidades.'
		);
	});
});
