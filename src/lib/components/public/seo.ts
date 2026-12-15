import type { Locale } from '#lib/i18n/locale.ts';
import type { ProfileVM, ProjectPageVM } from '#lib/content/view-models.ts';

// Structured data (RF-017). Plain `.ts`, outside wuchale's globs: schema.org keys and types such as
// `Person` must never be extracted as copy.

export type JsonLd = Record<string, unknown>;

/** `JSON.stringify` safe inside a `<script>` text node: no `<`, `>` or `&` survive literally. */
export function scriptJson(value: JsonLd): string {
	return JSON.stringify(value)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026');
}

export function personJsonLd(profile: ProfileVM, url: string, origin: string): JsonLd {
	return {
		'@context': 'https://schema.org',
		'@type': 'Person',
		name: profile.name,
		jobTitle: profile.headline,
		description: profile.bio.join(' '),
		email: `mailto:${profile.email}`,
		url,
		image: profile.portrait ? new URL(profile.portrait.fallback, origin).href : undefined,
		homeLocation: { '@type': 'Place', name: profile.location },
		sameAs: [profile.githubUrl, profile.linkedinUrl]
	};
}

export function creativeWorkJsonLd(
	vm: ProjectPageVM,
	locale: Locale,
	url: string,
	origin: string,
	image: string | null
): JsonLd {
	return {
		'@context': 'https://schema.org',
		'@type': 'CreativeWork',
		name: vm.title,
		headline: vm.title,
		abstract: vm.pitch,
		inLanguage: locale,
		url,
		dateCreated: vm.period.start.iso,
		keywords: vm.stack.join(', '),
		image: image ? new URL(image, origin).href : undefined
	};
}

/** `og:locale` value of a locale. */
export function ogLocale(locale: Locale): string {
	return locale === 'pt-BR' ? 'pt_BR' : 'en_US';
}
