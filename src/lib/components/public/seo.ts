import type { Locale } from '#lib/i18n/locale.ts';
import type {
	EducationVM,
	NowVM,
	ProfileVM,
	ProjectPageVM,
	SkillGroupVM
} from '#lib/content/view-models.ts';

// Structured data (RF-017): one connected `@graph` per page, with stable ids (`/#person`,
// `/#website`, `<page>#webpage`, `<page>#breadcrumb`, `<page>#article`). Plain `.ts`, outside
// wuchale's globs: schema.org keys and types such as `Person` must never be extracted as copy, so
// localized labels (breadcrumb names, page names) come in as arguments from the `.svelte` pages.

export type JsonLd = Record<string, unknown>;
export type Crumb = { name: string; url: string };

/** The name Micael's LinkedIn slug, email and 2022 IJSNET paper byline use. */
const ALTERNATE_NAME = 'Micael Fernandes';

/** `JSON.stringify` safe inside a `<script>` text node: no `<`, `>` or `&` survive literally. */
export function scriptJson(value: JsonLd): string {
	return JSON.stringify(value)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026');
}

/** `og:locale` value of a locale. */
export function ogLocale(locale: Locale): string {
	return locale === 'pt-BR' ? 'pt_BR' : 'en_US';
}

const personId = (origin: string) => `${origin}/#person`;
const websiteId = (origin: string) => `${origin}/#website`;
const abs = (path: string, origin: string) => new URL(path, origin).href;
const ref = (id: string): JsonLd => ({ '@id': id });

function graph(nodes: JsonLd[]): JsonLd {
	return { '@context': 'https://schema.org', '@graph': nodes };
}

/** One page of the site: its absolute URL, its `<title>` and what it shares. */
export type PageInfo = {
	url: string;
	name: string;
	locale: Locale;
	origin: string;
	/** Root-relative OG image path, as passed to `<Seo image>`. */
	image: string | null;
};

function webPage(type: string, page: PageInfo, extra: JsonLd = {}): JsonLd {
	return {
		'@type': type,
		'@id': `${page.url}#webpage`,
		url: page.url,
		name: page.name,
		inLanguage: page.locale,
		isPartOf: ref(websiteId(page.origin)),
		...(page.image && {
			primaryImageOfPage: { '@type': 'ImageObject', url: abs(page.image, page.origin) }
		}),
		...extra
	};
}

function breadcrumb(page: PageInfo, crumbs: Crumb[]): JsonLd {
	return {
		'@type': 'BreadcrumbList',
		'@id': `${page.url}#breadcrumb`,
		itemListElement: crumbs.map((crumb, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name: crumb.name,
			item: crumb.url
		}))
	};
}

/** What the Person node is built from; the home and résumé view models both carry it. */
export type PersonInput = {
	profile: ProfileVM;
	now: NowVM | null;
	education: EducationVM[];
	skills: SkillGroupVM[];
};

function person({ profile, now, education, skills }: PersonInput, origin: string): JsonLd {
	const institutions = [...new Set(education.map((e) => e.institution))];
	const knowsAbout = [...new Set(skills.flatMap((group) => group.skills))];
	return {
		'@type': 'Person',
		'@id': personId(origin),
		name: profile.name,
		alternateName: ALTERNATE_NAME,
		url: abs('/', origin),
		...(profile.portrait && { image: abs(profile.portrait.fallback, origin) }),
		...(now && {
			jobTitle: now.role,
			worksFor: { '@type': 'Organization', name: now.company }
		}),
		description: profile.headline,
		email: `mailto:${profile.email}`,
		homeLocation: { '@type': 'Place', name: profile.location },
		...(institutions.length > 0 && {
			alumniOf: institutions.map((name) => ({ '@type': 'CollegeOrUniversity', name }))
		}),
		...(education.length > 0 && {
			hasCredential: education.map((e) => ({
				'@type': 'EducationalOccupationalCredential',
				credentialCategory: 'degree',
				name: `${e.degree}, ${e.field}`,
				recognizedBy: { '@type': 'CollegeOrUniversity', name: e.institution }
			}))
		}),
		...(knowsAbout.length > 0 && { knowsAbout }),
		sameAs: [profile.githubUrl, profile.linkedinUrl]
	};
}

/** The site node, on every page so `isPartOf` resolves in each graph; home adds the site-name details. */
function website(name: string, origin: string, extra: JsonLd = {}): JsonLd {
	return { '@type': 'WebSite', '@id': websiteId(origin), url: abs('/', origin), name, ...extra };
}

/** The author/publisher reference of a page that does not carry the full Person node. */
function author(name: string, origin: string): JsonLd {
	return { '@type': 'Person', '@id': personId(origin), name, url: abs('/', origin) };
}

/** Home: WebSite (the site name) + Person + ProfilePage. */
export function homeJsonLd(input: PersonInput, page: PageInfo): JsonLd {
	const id = personId(page.origin);
	return graph([
		website(input.profile.name, page.origin, {
			alternateName: new URL(page.origin).host,
			inLanguage: ['en', 'pt-BR'],
			publisher: ref(id)
		}),
		person(input, page.origin),
		webPage('ProfilePage', page, { about: ref(id), mainEntity: ref(id) })
	]);
}

/** Résumé: ProfilePage of the same Person, with its breadcrumb. */
export function resumeJsonLd(input: PersonInput, page: PageInfo, crumbs: Crumb[]): JsonLd {
	const id = personId(page.origin);
	return graph([
		website(input.profile.name, page.origin),
		person(input, page.origin),
		webPage('ProfilePage', page, {
			about: ref(id),
			mainEntity: ref(id),
			breadcrumb: ref(`${page.url}#breadcrumb`)
		}),
		breadcrumb(page, crumbs)
	]);
}

/** /projects: a CollectionPage whose main entity is the list of case studies, in display order. */
export function projectsJsonLd(
	authorName: string,
	description: string,
	items: { name: string; url: string }[],
	page: PageInfo,
	crumbs: Crumb[]
): JsonLd {
	const listId = `${page.url}#list`;
	return graph([
		website(authorName, page.origin),
		webPage('CollectionPage', page, {
			description,
			about: ref(personId(page.origin)),
			author: author(authorName, page.origin),
			breadcrumb: ref(`${page.url}#breadcrumb`),
			mainEntity: ref(listId)
		}),
		{
			'@type': 'ItemList',
			'@id': listId,
			numberOfItems: items.length,
			itemListElement: items.map((item, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				name: item.name,
				url: item.url
			}))
		},
		breadcrumb(page, crumbs)
	]);
}

/**
 * A case study: WebPage + Article by the Person (+ SoftwareSourceCode when its repository is
 * public). `description` matches the meta description; `temporalCoverage` is the project period
 * (`..` = ongoing); `dateModified` the last publish. No `datePublished`: the first publication
 * date is not recorded.
 */
export function caseStudyJsonLd(
	vm: ProjectPageVM,
	authorName: string,
	page: PageInfo,
	crumbs: Crumb[]
): JsonLd {
	const articleId = `${page.url}#article`;
	const sourceId = `${page.url}#source`;
	const image = page.image ?? vm.cover?.fallback ?? null;
	const repo = vm.links.repo;
	return graph([
		website(authorName, page.origin),
		webPage('WebPage', page, {
			breadcrumb: ref(`${page.url}#breadcrumb`),
			mainEntity: ref(articleId)
		}),
		{
			'@type': 'Article',
			'@id': articleId,
			headline: vm.title,
			description: vm.metaDescription ?? vm.pitch,
			url: page.url,
			inLanguage: page.locale,
			mainEntityOfPage: ref(`${page.url}#webpage`),
			isPartOf: ref(websiteId(page.origin)),
			author: author(authorName, page.origin),
			publisher: ref(personId(page.origin)),
			...(image && { image: [abs(image, page.origin)] }),
			...(vm.stack.length > 0 && { keywords: vm.stack }),
			temporalCoverage: `${vm.period.start.iso}/${vm.period.end?.iso ?? '..'}`,
			...(vm.updatedAt && { dateModified: vm.updatedAt }),
			...(repo && { about: ref(sourceId) })
		},
		...(repo
			? [
					{
						'@type': 'SoftwareSourceCode',
						'@id': sourceId,
						name: vm.title,
						codeRepository: repo,
						...(vm.stack.length > 0 && { programmingLanguage: vm.stack }),
						author: ref(personId(page.origin))
					}
				]
			: []),
		breadcrumb(page, crumbs)
	]);
}
