import type { Config } from '@sveltejs/adapter-vercel';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import { pagePath, type PublicPage } from '#lib/components/public/links.ts';
import { LOCALES } from '#lib/i18n/locale.ts';
import { publishedProjectSlugs } from '#lib/server/content/public.ts';
import type { RequestHandler } from './$types';

/** ISR like the pages; `pathsFor` revalidates it when a project is (un)published. */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

const escapeXml = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every public page in both locales, each with its `xhtml:link` hreflang alternates. */
export const GET: RequestHandler = async () => {
	const slugs = await publishedProjectSlugs();
	const pages: PublicPage[] = [
		{ route: 'home' },
		{ route: 'projects' },
		...slugs.map((slug) => ({ route: 'project' as const, slug })),
		{ route: 'resume' }
	];
	const url = (page: PublicPage, locale: (typeof LOCALES)[number]) =>
		escapeXml(new URL(pagePath(page, locale), ORIGIN).href);

	const entries = pages.flatMap((page) => {
		const alternates = [
			...LOCALES.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(page, l)}"/>`),
			`<xhtml:link rel="alternate" hreflang="x-default" href="${url(page, 'en')}"/>`
		].join('');
		return LOCALES.map((locale) => `<url><loc>${url(page, locale)}</loc>${alternates}</url>`);
	});

	const body =
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
		entries.join('\n') +
		'\n</urlset>\n';

	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
