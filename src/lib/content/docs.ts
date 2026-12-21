import * as v from 'valibot';
import { LOCALES, type Locale } from '#lib/i18n/locale.ts';

export type { Locale } from '#lib/i18n/locale.ts';
export { LOCALES } from '#lib/i18n/locale.ts';

export type Localized<T> = { en: T; 'pt-BR': T };
export type YearMonth = string; // 'YYYY-MM'
export type Period = { start: YearMonth; end: YearMonth | null }; // null = present
export type MediaRef = { assetId: string; alt: Localized<string> };
/**
 * Search/share overrides of a page's `<title>` and meta description. Absent, null or blank in a
 * locale → the page's own fallback (project: title/pitch; profile: name + role/headline).
 */
export type MetaFields = {
	metaTitle?: Localized<string> | null;
	metaDescription?: Localized<string> | null;
};

export type ProjectDoc = {
	slug: string;
	title: Localized<string>;
	pitch: Localized<string>;
	role: Localized<string>;
	period: Period;
	stack: string[];
	metrics: { label: Localized<string>; value: string }[];
	visibility: 'public' | 'confidential';
	links: { live: string | null; repo: string | null }; // both null when confidential
	/** Confidential only, optional: the product/company label shown instead of the experience's company. */
	anonymizedCompany: Localized<string> | null;
	experienceId: string | null;
	cover: MediaRef | null;
	gallery: MediaRef[];
	body: Localized<string>; // Markdown (Q15)
} & MetaFields;
export type ExperienceDoc = {
	company: string;
	companyLogo: MediaRef | null;
	title: Localized<string>;
	period: Period;
	location: Localized<string>;
	workMode: 'onsite' | 'hybrid' | 'remote';
	summary: Localized<string>;
	highlights: Localized<string>[];
	stack: string[];
};
export type EducationDoc = {
	institution: string;
	degree: Localized<string>;
	field: Localized<string>;
	period: Period;
	description: Localized<string> | null;
};
export type CertificationDoc = {
	issuer: string;
	name: Localized<string>;
	issuedAt: YearMonth;
	expiresAt: YearMonth | null;
	credentialUrl: string | null;
};
export type SkillGroupDoc = { name: Localized<string>; skills: string[] };
export type TestimonialDoc = {
	author: string;
	authorTitle: Localized<string>;
	authorUrl: string | null;
	relation: Localized<string>;
	quote: Localized<string>;
	/** The locale holding the author's own words; the other one is a translation. */
	originalLocale: Locale;
	avatar: MediaRef | null;
	givenAt: YearMonth;
};
export type ProfileDoc = {
	name: string;
	headline: Localized<string>;
	bio: Localized<string>;
	location: Localized<string>;
	availability: Localized<string> | null;
	avatar: MediaRef | null; // square-ish photo (goo portrait + dock)
	timezone: string; // IANA, e.g. 'America/Sao_Paulo'
	email: string;
	linkedinUrl: string;
	githubUrl: string;
} & MetaFields;
export type DocByKind = {
	project: ProjectDoc;
	experience: ExperienceDoc;
	education: EducationDoc;
	certification: CertificationDoc;
	skill_group: SkillGroupDoc;
	testimonial: TestimonialDoc;
	profile: ProfileDoc;
};
export type EntryKind = keyof DocByKind;

// Draft schemas are shape-valid only: empty strings pass, completeness decides publishability.

const localized = v.object({ en: v.string(), 'pt-BR': v.string() });
/** `YYYY-MM`, or empty while drafting. */
const yearMonth = v.union([v.literal(''), v.pipe(v.string(), v.regex(/^\d{4}-(0[1-9]|1[0-2])$/))]);
const period = v.object({ start: yearMonth, end: v.nullable(yearMonth) });
const mediaRef = v.object({ assetId: v.string(), alt: localized });
/** Kebab-case, or empty while drafting. */
const slug = v.union([v.literal(''), v.pipe(v.string(), v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))]);
const metaFields = {
	metaTitle: v.optional(v.nullable(localized)),
	metaDescription: v.optional(v.nullable(localized))
};

const projectSchema = v.object({
	slug,
	title: localized,
	pitch: localized,
	role: localized,
	period,
	stack: v.array(v.string()),
	metrics: v.array(v.object({ label: localized, value: v.string() })),
	visibility: v.picklist(['public', 'confidential']),
	links: v.object({ live: v.nullable(v.string()), repo: v.nullable(v.string()) }),
	anonymizedCompany: v.nullable(localized),
	experienceId: v.nullable(v.string()),
	cover: v.nullable(mediaRef),
	gallery: v.array(mediaRef),
	body: localized,
	...metaFields
});

const experienceSchema = v.object({
	company: v.string(),
	companyLogo: v.nullable(mediaRef),
	title: localized,
	period,
	location: localized,
	workMode: v.picklist(['onsite', 'hybrid', 'remote']),
	summary: localized,
	highlights: v.array(localized),
	stack: v.array(v.string())
});

const educationSchema = v.object({
	institution: v.string(),
	degree: localized,
	field: localized,
	period,
	description: v.nullable(localized)
});

const certificationSchema = v.object({
	issuer: v.string(),
	name: localized,
	issuedAt: yearMonth,
	expiresAt: v.nullable(yearMonth),
	credentialUrl: v.nullable(v.string())
});

const skillGroupSchema = v.object({ name: localized, skills: v.array(v.string()) });

const testimonialSchema = v.object({
	author: v.string(),
	authorTitle: localized,
	authorUrl: v.nullable(v.string()),
	relation: localized,
	quote: localized,
	originalLocale: v.picklist(LOCALES),
	avatar: v.nullable(mediaRef),
	givenAt: yearMonth
});

const profileSchema = v.object({
	name: v.string(),
	headline: localized,
	bio: localized,
	location: localized,
	availability: v.nullable(localized),
	avatar: v.nullable(mediaRef),
	timezone: v.string(),
	email: v.string(),
	linkedinUrl: v.string(),
	githubUrl: v.string(),
	...metaFields
});

/** Draft schemas: shape-valid, empty strings allowed. Used at save. */
export const draftSchemas: { [K in EntryKind]: v.GenericSchema<DocByKind[K]> } = {
	project: projectSchema,
	experience: experienceSchema,
	education: educationSchema,
	certification: certificationSchema,
	skill_group: skillGroupSchema,
	testimonial: testimonialSchema,
	profile: profileSchema
};

const emptyLocalized = (): Localized<string> => ({ en: '', 'pt-BR': '' });
const emptyPeriod = (): Period => ({ start: '', end: null });

const emptyDocs: { [K in EntryKind]: () => DocByKind[K] } = {
	project: () => ({
		slug: '',
		title: emptyLocalized(),
		pitch: emptyLocalized(),
		role: emptyLocalized(),
		period: emptyPeriod(),
		stack: [],
		metrics: [],
		visibility: 'public',
		links: { live: null, repo: null },
		anonymizedCompany: null,
		experienceId: null,
		cover: null,
		gallery: [],
		body: emptyLocalized(),
		metaTitle: null,
		metaDescription: null
	}),
	experience: () => ({
		company: '',
		companyLogo: null,
		title: emptyLocalized(),
		period: emptyPeriod(),
		location: emptyLocalized(),
		workMode: 'onsite',
		summary: emptyLocalized(),
		highlights: [],
		stack: []
	}),
	education: () => ({
		institution: '',
		degree: emptyLocalized(),
		field: emptyLocalized(),
		period: emptyPeriod(),
		description: null
	}),
	certification: () => ({
		issuer: '',
		name: emptyLocalized(),
		issuedAt: '',
		expiresAt: null,
		credentialUrl: null
	}),
	skill_group: () => ({ name: emptyLocalized(), skills: [] }),
	testimonial: () => ({
		author: '',
		authorTitle: emptyLocalized(),
		authorUrl: null,
		relation: emptyLocalized(),
		quote: emptyLocalized(),
		originalLocale: 'en',
		avatar: null,
		givenAt: ''
	}),
	profile: () => ({
		name: '',
		headline: emptyLocalized(),
		bio: emptyLocalized(),
		location: emptyLocalized(),
		availability: null,
		avatar: null,
		timezone: '',
		email: '',
		linkedinUrl: '',
		githubUrl: '',
		metaTitle: null,
		metaDescription: null
	})
};

/** A fresh, blank doc of `kind` (new objects on every call). */
export function emptyDoc<K extends EntryKind>(kind: K): DocByKind[K] {
	return emptyDocs[kind]();
}
