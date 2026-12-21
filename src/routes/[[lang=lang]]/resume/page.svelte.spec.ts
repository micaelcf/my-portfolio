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
	});
});
