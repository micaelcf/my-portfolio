import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { Locale } from '#lib/i18n/locale.ts';
import { localeParam } from '#lib/i18n/locale.ts';

/** A public page, independent of its locale. */
export type PublicPage =
	| { route: 'home' }
	| { route: 'projects' }
	| { route: 'project'; slug: string }
	| { route: 'resume' };

/** Typed, base-aware href for links (`resolve`). Relative during SSR, so never for absolute URLs. */
export function pageHref(page: PublicPage, locale: Locale): ResolvedPathname {
	const lang = localeParam(locale);
	switch (page.route) {
		case 'home':
			return resolve('/[[lang=lang]]', { lang });
		case 'projects':
			return resolve('/[[lang=lang]]/projects', { lang });
		case 'project':
			return resolve('/[[lang=lang]]/projects/[slug]', { lang, slug: page.slug });
		case 'resume':
			return resolve('/[[lang=lang]]/resume', { lang });
	}
}

/** Root-relative path of a page in a locale, for absolute URLs (canonical, hreflang, sitemap). */
export function pagePath(page: PublicPage, locale: Locale): string {
	const prefix = locale === 'pt-BR' ? '/pt' : '';
	switch (page.route) {
		case 'home':
			return prefix || '/';
		case 'projects':
			return `${prefix}/projects`;
		case 'project':
			return `${prefix}/projects/${encodeURIComponent(page.slug)}`;
		case 'resume':
			return `${prefix}/resume`;
	}
}

/** The public page a route id + params point at; unknown routes fall back to home. */
export function pageFromRoute(
	routeId: string | null,
	params: Partial<Record<string, string>>
): PublicPage {
	switch (routeId) {
		case '/[[lang=lang]]/projects':
			return { route: 'projects' };
		case '/[[lang=lang]]/projects/[slug]':
			return { route: 'project', slug: params.slug ?? '' };
		case '/[[lang=lang]]/resume':
			return { route: 'resume' };
		default:
			return { route: 'home' };
	}
}

/** Stable résumé PDF alias of a locale (`/resume.pdf`, `/pt/resume.pdf`). */
export function resumePdfHref(locale: Locale): ResolvedPathname {
	return resolve('/[[lang=lang]]/resume.pdf', { lang: localeParam(locale) });
}
