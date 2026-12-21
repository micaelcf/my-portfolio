import type { Config } from '@sveltejs/adapter-vercel';
import { error } from '@sveltejs/kit';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import { pagePath } from '#lib/components/public/links.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import { discoveryProjects } from '#lib/server/content/discovery.ts';
import { projectMarkdown } from '#lib/server/content/markdown-twin.ts';
import { publishedProfile } from '#lib/server/content/public.ts';
import type { RequestHandler } from './$types';

/** ISR like the case-study page (endpoints don't inherit the layout `config`); `pathsFor` revalidates both. */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

/**
 * The case study as Markdown, for agents and LLM fetchers. It duplicates the HTML page, so it names
 * that page as canonical in a `Link` header (search engines consolidate on the HTML) instead of
 * `X-Robots-Tag: noindex`: noindex would also tell AI fetchers that honour robots directives to
 * skip the one format made for them.
 */
export const GET: RequestHandler = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [[project], profile] = await Promise.all([
		discoveryProjects(params.slug),
		publishedProfile()
	]);
	if (!project) error(404, 'Not found');
	const canonical = new URL(pagePath({ route: 'project', slug: params.slug }, locale), ORIGIN).href;
	return new Response(projectMarkdown(project, locale, ORIGIN, profile.name), {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			link: `<${canonical}>; rel="canonical"`,
			...(project.publishedAt && { 'last-modified': project.publishedAt.toUTCString() })
		}
	});
};
