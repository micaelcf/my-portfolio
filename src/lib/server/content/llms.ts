import type { ExperienceDoc, Locale, ProfileDoc } from '#lib/content/docs.ts';
import { currentExperience, toProjectCardVM } from '#lib/content/view-models.ts';
import { pagePath, type PublicPage } from '#lib/components/public/links.ts';
import type { DiscoveryProject } from './discovery.ts';
import { periodLabel, projectMarkdown, projectMarkdownPath } from './markdown-twin.ts';

/**
 * `/llms.txt` (llmstxt.org): an H1, a one-line summary, then sections of Markdown links. Built from
 * published content only, facts the pages already show; no instructions to models.
 */

export type LlmsContent = {
	profile: ProfileDoc;
	experiences: ExperienceDoc[];
	projects: DiscoveryProject[];
	/** Locales with an uploaded résumé PDF. */
	resumeLocales: Locale[];
};

const LINE_LABELS = {
	en: { company: 'Company', period: 'Period', confidential: 'Confidential.', source: 'Source' },
	'pt-BR': {
		company: 'Empresa',
		period: 'Período',
		confidential: 'Confidencial.',
		source: 'Código-fonte'
	}
} satisfies Record<Locale, Record<string, string>>;

/** One case study: link to its Markdown twin, pitch, company, period, and its public source. */
function projectLine(project: DiscoveryProject, locale: Locale, origin: string): string {
	const vm = toProjectCardVM(project.doc, locale, () => null, project.experience);
	const l = LINE_LABELS[locale];
	const notes = [
		vm.pitch,
		vm.company ? `${l.company}: ${vm.company}.` : '',
		`${l.period}: ${periodLabel(vm.period, locale)}.`,
		vm.confidential ? l.confidential : '',
		vm.links.repo ? `${l.source}: ${vm.links.repo}` : ''
	].filter(Boolean);
	const url = new URL(projectMarkdownPath(vm.slug, locale), origin).href;
	return `- [${vm.title}](${url}): ${notes.join(' ')}`;
}

export function llmsTxt(
	{ profile, experiences, projects, resumeLocales }: LlmsContent,
	origin: string
): string {
	const url = (page: PublicPage, locale: Locale) => new URL(pagePath(page, locale), origin).href;
	const current = currentExperience(experiences);
	const n = projects.length;

	const summary = [
		`${profile.location.en}.`,
		current ? `Currently ${current.title.en} at ${current.company}.` : '',
		`This site is his portfolio: ${n} case ${n === 1 ? 'study' : 'studies'}, a résumé and a contact form, in English (site root) and Brazilian Portuguese (under /pt).`,
		'Every case study also has a Markdown version: its URL plus `.md`.'
	].filter(Boolean);

	return [
		`# ${profile.name}`,
		`> ${profile.headline.en}`,
		summary.join(' '),
		'## Pages',
		[
			`- [Home](${url({ route: 'home' }, 'en')}): who he is, featured case studies, experience, testimonials and contact`,
			`- [Case studies](${url({ route: 'projects' }, 'en')}): all ${n} case studies with role, period and stack`,
			`- [Résumé](${url({ route: 'resume' }, 'en')}): experience, education, certifications and skills`,
			...(resumeLocales.includes('en')
				? [`- [Résumé (PDF)](${new URL('/resume.pdf', origin).href}): the latest résumé as a PDF`]
				: [])
		].join('\n'),
		'## Case studies',
		projects.map((p) => projectLine(p, 'en', origin)).join('\n'),
		'## Contact',
		[
			`- Email: ${profile.email} (the home page also has a contact form)`,
			`- [LinkedIn](${profile.linkedinUrl}): professional profile`,
			`- [GitHub](${profile.githubUrl}): public repositories`
		].join('\n'),
		'## Em português (pt-BR)',
		[
			`- [Início](${url({ route: 'home' }, 'pt-BR')}): o mesmo site em português do Brasil`,
			`- [Projetos](${url({ route: 'projects' }, 'pt-BR')}): os ${n} estudos de caso`,
			`- [Currículo](${url({ route: 'resume' }, 'pt-BR')}): experiência, formação, certificações e habilidades`,
			...(resumeLocales.includes('pt-BR')
				? [
						`- [Currículo (PDF)](${new URL('/pt/resume.pdf', origin).href}): o currículo mais recente em PDF`
					]
				: []),
			...projects.map((p) => projectLine(p, 'pt-BR', origin))
		].join('\n'),
		'## Optional',
		[
			`- [All case studies in one file](${new URL('/llms-full.txt', origin).href}): every case study's Markdown version, in English`,
			`- [Sitemap](${new URL('/sitemap.xml', origin).href}): every public URL in both languages`
		].join('\n')
	]
		.join('\n\n')
		.concat('\n');
}

/** `/llms-full.txt`: every English case-study twin, in display order, nested under one H1. */
export function llmsFullTxt(
	profile: ProfileDoc,
	projects: DiscoveryProject[],
	origin: string
): string {
	const intro = [
		`# ${profile.name}: case studies`,
		`> ${profile.headline.en}`,
		`Every case study on ${new URL('/', origin).href}, in English and in display order. Each one is also at its own URL plus \`.md\`, and in Brazilian Portuguese under /pt.`
	].join('\n\n');
	return [intro, ...projects.map((p) => projectMarkdown(p, 'en', origin, profile.name, 2).trim())]
		.join('\n\n---\n\n')
		.concat('\n');
}
