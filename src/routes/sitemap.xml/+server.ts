import type { Config } from '@sveltejs/adapter-vercel';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import { pagePath, type PublicPage } from '#lib/components/public/links.ts';
import type { EntryKind } from '#lib/content/docs.ts';
import { LOCALES } from '#lib/i18n/locale.ts';
import { sitemapContent } from '#lib/server/content/discovery.ts';
import type { RequestHandler } from './$types';

/** ISR like the pages; `pathsFor` revalidates it on every publish (lastmod reads every kind). */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

const escapeXml = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The kinds each listing page renders (the same pages `pathsFor` revalidates for them). */
const RENDERS: Record<'home' | 'projects' | 'resume', EntryKind[]> = {
	home: [
		'profile',
		'experience',
		'project',
		'education',
		'certification',
		'skill_group',
		'testimonial'
	],
	projects: ['profile', 'experience', 'project'],
	// `/resume` lists the case studies under their experience.
	resume: ['profile', 'experience', 'project', 'education', 'certification', 'skill_group']
};

/**
 * Every public page in both locales, each with its `xhtml:link` hreflang alternates and a
 * `lastmod`: a project's (or its linked experience's) latest publish, or the latest publish among
 * the kinds a page renders.
 */
export const GET: RequestHandler = async () => {
	const { projects, latest } = await sitemapContent();
	const newest = (kinds: EntryKind[]) =>
		kinds.reduce<Date | null>((acc, kind) => {
			const at = latest[kind];
			return at && (!acc || at > acc) ? at : acc;
		}, null);
	const pages: { page: PublicPage; lastmod: Date | null }[] = [
		{ page: { route: 'home' }, lastmod: newest(RENDERS.home) },
		{ page: { route: 'projects' }, lastmod: newest(RENDERS.projects) },
		...projects.map(({ slug, lastmod }) => ({
			page: { route: 'project' as const, slug },
			lastmod
		})),
		{ page: { route: 'resume' }, lastmod: newest(RENDERS.resume) }
	];
	const url = (page: PublicPage, locale: (typeof LOCALES)[number]) =>
		escapeXml(new URL(pagePath(page, locale), ORIGIN).href);

	const entries = pages.flatMap(({ page, lastmod }) => {
		const alternates = [
			...LOCALES.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(page, l)}"/>`),
			`<xhtml:link rel="alternate" hreflang="x-default" href="${url(page, 'en')}"/>`
		].join('');
		const mod = lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : '';
		return LOCALES.map((locale) => `<url><loc>${url(page, locale)}</loc>${mod}${alternates}</url>`);
	});

	const body =
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
		entries.join('\n') +
		'\n</urlset>\n';

	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
