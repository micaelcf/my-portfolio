export type Locale = 'en' | 'pt-BR';
export const LOCALES: readonly Locale[] = ['en', 'pt-BR'];

/** URL segment → locale. English has no prefix. */
export function segmentToLocale(segment: string | undefined): Locale {
	return segment === 'pt' ? 'pt-BR' : 'en';
}

/** Locale → value for the `[[lang=lang]]` route param (undefined = no prefix). */
export function localeParam(locale: Locale): 'pt' | undefined {
	return locale === 'pt-BR' ? 'pt' : undefined;
}

/** Locale of a public pathname. Backoffice and API paths are always English. */
export function localeFromPath(pathname: string): Locale {
	return pathname === '/pt' || pathname.startsWith('/pt/') ? 'pt-BR' : 'en';
}
