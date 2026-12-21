import type {
	CertificationDoc,
	EducationDoc,
	ExperienceDoc,
	Locale,
	Localized,
	MediaRef,
	ProfileDoc,
	ProjectDoc,
	SkillGroupDoc,
	TestimonialDoc,
	YearMonth
} from '#lib/content/docs.ts';
import { renderMarkdown } from '#lib/content/markdown.ts';

// The Q20 seam: ISR loads and the editor preview both build view models with these mappers.

export type ResolvedMedia = {
	srcset: { avif: string; webp: string };
	fallback: string;
	width: number;
	height: number;
};
export type MediaResolver = (ref: MediaRef) => ResolvedMedia | null;
/** Markdown body image lookup by content hash. Server only: the preview passes none (plain `<img>`). */
export type BodyImageResolver = (hash: string) => ResolvedMedia | null;

export type ImageVM = ResolvedMedia & { alt: string };
export type MonthVM = { iso: YearMonth; label: string };
/** `end: null` = present. */
export type PeriodVM = { start: MonthVM; end: MonthVM | null };

export type ProjectCardVM = {
	slug: string;
	title: string;
	pitch: string;
	role: string;
	period: PeriodVM;
	stack: string[];
	confidential: boolean;
	/** The linked experience's company, or `anonymizedCompany` for a confidential project when set. */
	company: string | null;
	cover: ImageVM | null;
	/** Both null for confidential projects. */
	links: { live: string | null; repo: string | null };
};
export type ProjectPageVM = ProjectCardVM & {
	metrics: { label: string; value: string }[];
	gallery: ImageVM[];
	/** Sanitized HTML from `renderMarkdown`, with media images enhanced. */
	bodyHtml: string;
	/** Search/share overrides in the page locale; null → title / pitch. */
	metaTitle: string | null;
	metaDescription: string | null;
	/** ISO 8601 time of the entry's last publish; null in the editor preview. */
	updatedAt: string | null;
};
/** A published project as other pages link to it (experience entries, related case studies). */
export type CaseStudyRef = {
	slug: string;
	title: Localized<string>;
	pitch: Localized<string>;
	experienceId: string | null;
};
export type CaseStudyLinkVM = { slug: string; title: string; pitch: string };
export type ExperienceVM = {
	company: string;
	logo: ImageVM | null;
	title: string;
	period: PeriodVM;
	location: string;
	workMode: ExperienceDoc['workMode'];
	summary: string;
	highlights: string[];
	stack: string[];
	/** Published case studies built in this role, in display order. */
	caseStudies: CaseStudyLinkVM[];
};
export type EducationVM = {
	institution: string;
	degree: string;
	field: string;
	period: PeriodVM;
	description: string | null;
};
export type CertificationVM = {
	issuer: string;
	name: string;
	issued: MonthVM;
	expires: MonthVM | null;
	credentialUrl: string | null;
};
export type SkillGroupVM = { name: string; skills: string[] };
export type TestimonialVM = {
	author: string;
	title: string;
	/** The author's LinkedIn profile. */
	url: string | null;
	relation: string;
	/** The quote in the page locale, split into paragraphs. */
	quote: string[];
	/** The author's own language when the page shows a translation; null on the original. */
	translatedFrom: Locale | null;
	avatar: ImageVM | null; // null → initials monogram
};

export type ProfileVM = {
	name: string;
	headline: string;
	/** Paragraphs (the doc separates them with blank lines). */
	bio: string[];
	location: string;
	availability: string | null;
	timezone: string;
	email: string;
	githubUrl: string;
	linkedinUrl: string;
	portrait: ResolvedMedia | null; // null → monogram blob fallback
	/** Search/share overrides in the page locale; null → the page's fallback. */
	metaTitle: string | null;
	metaDescription: string | null;
};
/** The current role: experience with `period.end = null`, latest start. */
export type NowVM = { role: string; company: string };

export type HomeVM = {
	profile: ProfileVM;
	now: NowVM | null;
	resumeLocales: Locale[]; // locales with a resume_file row
	experiences: ExperienceVM[]; // position asc, then start desc
	education: EducationVM[]; // structured data only (Person alumniOf / credential)
	featuredProjects: ProjectCardVM[]; // featured = true, position asc
	skills: SkillGroupVM[];
	testimonials: TestimonialVM[]; // published, position asc
	stats: HomeStatsVM;
};
/** The Now strip's static metrics. Counts are computed at render time (ISR). */
export type HomeStatsVM = {
	/**
	 * Earliest experience start; null without experiences. The strip counts whole years from it on
	 * the viewer's clock (`yearsSince`), since the ISR page is cached indefinitely.
	 */
	since: YearMonth | null;
	/** Distinct organizations across published experiences (units of one org count once). */
	companies: number;
	/** Every published project, featured or not. */
	caseStudies: number;
};
export type HomeInput = {
	profile: ProfileDoc;
	experiences: ExperienceDoc[];
	featured: ProjectDoc[];
	skills: SkillGroupDoc[];
	testimonials: TestimonialDoc[];
	resumeLocales: Locale[];
	/** Published experiences by entry id, so project cards can show the company. */
	experienceById?: Record<string, ExperienceDoc>;
	/** All published projects, not only the featured ones. */
	publishedProjectCount: number;
	education?: EducationDoc[];
} & ExperienceLinks;

/** Links each experience to its case studies; absent in editor previews. */
type ExperienceLinks = {
	/** Entry ids of `experiences`, in the same order. */
	experienceIds?: string[];
	/** Every published project, in display order. */
	caseStudies?: CaseStudyRef[];
};

export type ResumeInput = {
	profile: ProfileDoc;
	experiences: ExperienceDoc[];
	education: EducationDoc[];
	certifications: CertificationDoc[];
	skills: SkillGroupDoc[];
	resumeLocales: Locale[];
} & ExperienceLinks;
export type ResumeVM = {
	profile: ProfileVM;
	now: NowVM | null;
	experiences: ExperienceVM[];
	education: EducationVM[];
	certifications: CertificationVM[];
	skills: SkillGroupVM[];
	resumeLocales: Locale[]; // locales with a resume_file row
};

type Precision = 'month' | 'year';
const periodFormats = new Map<string, Intl.DateTimeFormat>();

function month(iso: YearMonth, locale: Locale, precision: Precision = 'month'): MonthVM {
	const key = `${locale}:${precision}`;
	let format = periodFormats.get(key);
	if (!format) {
		format = new Intl.DateTimeFormat(locale, {
			...(precision === 'month' && { month: 'short' }),
			year: 'numeric',
			timeZone: 'UTC'
		});
		periodFormats.set(key, format);
	}
	const [year, mon] = iso.split('-').map(Number);
	return { iso, label: format.format(Date.UTC(year, mon - 1, 1)) };
}

/** Degrees are known by year only, so education shows years; roles and projects show months. */
function period(
	p: ExperienceDoc['period'],
	locale: Locale,
	precision: Precision = 'month'
): PeriodVM {
	return {
		start: month(p.start, locale, precision),
		end: p.end === null ? null : month(p.end, locale, precision)
	};
}

const PARAGRAPH_BREAK = /\n\s*\n/;

function paragraphs(text: string): string[] {
	return text
		.split(PARAGRAPH_BREAK)
		.map((p) => p.trim())
		.filter((p) => p !== '');
}

function image(ref: MediaRef | null, locale: Locale, media: MediaResolver): ImageVM | null {
	if (ref === null) return null;
	const resolved = media(ref);
	return resolved && { ...resolved, alt: ref.alt[locale] };
}

export function toProjectCardVM(
	doc: ProjectDoc,
	locale: Locale,
	media: MediaResolver,
	experience: ExperienceDoc | null = null
): ProjectCardVM {
	const confidential = doc.visibility === 'confidential';
	return {
		slug: doc.slug,
		title: doc.title[locale],
		pitch: doc.pitch[locale],
		role: doc.role[locale],
		period: period(doc.period, locale),
		stack: doc.stack,
		confidential,
		company:
			confidential && doc.anonymizedCompany
				? doc.anonymizedCompany[locale]
				: (experience?.company ?? null),
		cover: image(doc.cover, locale, media),
		links: confidential ? { live: null, repo: null } : { ...doc.links }
	};
}

/** A meta override in `locale`, or null when absent or blank (the page falls back). */
function meta(value: Localized<string> | null | undefined, locale: Locale): string | null {
	const text = value?.[locale].trim() ?? '';
	return text === '' ? null : text;
}

export function toProjectPageVM(
	doc: ProjectDoc,
	locale: Locale,
	media: MediaResolver,
	experience: ExperienceDoc | null,
	bodyImages?: BodyImageResolver,
	publishedAt: Date | null = null
): ProjectPageVM {
	return {
		...toProjectCardVM(doc, locale, media, experience),
		metrics: doc.metrics.map((m) => ({ label: m.label[locale], value: m.value })),
		gallery: doc.gallery.flatMap((ref) => image(ref, locale, media) ?? []),
		bodyHtml: enhanceMediaImages(renderMarkdown(doc.body[locale], locale), bodyImages),
		metaTitle: meta(doc.metaTitle, locale),
		metaDescription: meta(doc.metaDescription, locale),
		updatedAt: publishedAt?.toISOString() ?? null
	};
}

function toCaseStudyLinkVM(ref: CaseStudyRef, locale: Locale): CaseStudyLinkVM {
	return { slug: ref.slug, title: ref.title[locale], pitch: ref.pitch[locale] };
}

/**
 * Up to `max` case studies to read after `slug`: those from the same experience when there are at
 * least two, otherwise topped up to `max` with the nearest neighbours in display order (next first).
 */
export function relatedCaseStudies(
	refs: CaseStudyRef[],
	slug: string,
	locale: Locale,
	max = 3
): CaseStudyLinkVM[] {
	const index = refs.findIndex((ref) => ref.slug === slug);
	if (index < 0) return [];
	const { experienceId } = refs[index];
	const picked: CaseStudyRef[] =
		experienceId === null
			? []
			: refs.filter((ref, i) => i !== index && ref.experienceId === experienceId).slice(0, max);
	if (picked.length < 2) {
		for (let distance = 1; picked.length < max && distance < refs.length; distance++) {
			for (const i of [index + distance, index - distance]) {
				const ref = refs[i];
				if (ref && picked.length < max && !picked.includes(ref)) picked.push(ref);
			}
		}
	}
	return picked.map((ref) => toCaseStudyLinkVM(ref, locale));
}

/** Each experience's published case studies, aligned with `experiences`. */
function caseStudiesByExperience(
	input: ExperienceLinks & { experiences: ExperienceDoc[] },
	locale: Locale
): CaseStudyLinkVM[][] {
	const { experienceIds, caseStudies = [] } = input;
	return input.experiences.map((_, i) => {
		const id = experienceIds?.[i];
		if (id === undefined) return [];
		return caseStudies
			.filter((ref) => ref.experienceId === id)
			.map((ref) => toCaseStudyLinkVM(ref, locale));
	});
}

// `renderMarkdown` output comes from rehype-stringify: attribute values are double-quoted and
// never contain `"`, and `<img` inside code is escaped, so this matches real image tags only.
const IMG_TAG = /<img((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>/g;
const MEDIA_SRC = /\ssrc="\/media\/([0-9a-f]+)\.[a-z0-9]+"/;
const BODY_SIZES = '(min-width: 48rem) 48rem, 100vw';

/**
 * Post-processes rendered Markdown (never `renderMarkdown` itself, which must keep its parity):
 * every `/media/<hash>` image gets `loading="lazy" decoding="async"`; when the hash resolves, it
 * also gets intrinsic dimensions and a `<picture>` with AVIF/WebP sources.
 */
function enhanceMediaImages(html: string, bodyImages: BodyImageResolver | undefined): string {
	return html.replace(IMG_TAG, (tag, attrs: string) => {
		const hash = MEDIA_SRC.exec(attrs)?.[1];
		if (hash === undefined) return tag;
		const resolved = bodyImages?.(hash) ?? null;
		if (resolved === null) return `<img${attrs} loading="lazy" decoding="async">`;
		const img = `<img${attrs} width="${resolved.width}" height="${resolved.height}" loading="lazy" decoding="async">`;
		// An animated image has no AVIF variants (see ingestImage): no AVIF source then.
		const avif = resolved.srcset.avif
			? `<source type="image/avif" srcset="${resolved.srcset.avif}" sizes="${BODY_SIZES}">`
			: '';
		return (
			`<picture>${avif}` +
			`<source type="image/webp" srcset="${resolved.srcset.webp}" sizes="${BODY_SIZES}">` +
			`${img}</picture>`
		);
	});
}

export function toExperienceVM(
	doc: ExperienceDoc,
	locale: Locale,
	media: MediaResolver,
	caseStudies: CaseStudyLinkVM[] = []
): ExperienceVM {
	return {
		company: doc.company,
		logo: image(doc.companyLogo, locale, media),
		title: doc.title[locale],
		period: period(doc.period, locale),
		location: doc.location[locale],
		workMode: doc.workMode,
		summary: doc.summary[locale],
		highlights: doc.highlights.map((h) => h[locale]),
		stack: doc.stack,
		caseStudies
	};
}

function toEducationVM(doc: EducationDoc, locale: Locale): EducationVM {
	return {
		institution: doc.institution,
		degree: doc.degree[locale],
		field: doc.field[locale],
		period: period(doc.period, locale, 'year'),
		description: doc.description?.[locale] ?? null
	};
}

function toCertificationVM(doc: CertificationDoc, locale: Locale): CertificationVM {
	return {
		issuer: doc.issuer,
		name: doc.name[locale],
		issued: month(doc.issuedAt, locale),
		expires: doc.expiresAt === null ? null : month(doc.expiresAt, locale),
		credentialUrl: doc.credentialUrl
	};
}

function toSkillGroupVM(doc: SkillGroupDoc, locale: Locale): SkillGroupVM {
	return { name: doc.name[locale], skills: doc.skills };
}

export function toTestimonialVM(
	doc: TestimonialDoc,
	locale: Locale,
	media: MediaResolver
): TestimonialVM {
	return {
		author: doc.author,
		title: doc.authorTitle[locale],
		url: doc.authorUrl,
		relation: doc.relation[locale],
		quote: paragraphs(doc.quote[locale]),
		translatedFrom: doc.originalLocale === locale ? null : doc.originalLocale,
		avatar: image(doc.avatar, locale, media)
	};
}

function toProfileVM(doc: ProfileDoc, locale: Locale, media: MediaResolver): ProfileVM {
	return {
		name: doc.name,
		headline: doc.headline[locale],
		bio: paragraphs(doc.bio[locale]),
		location: doc.location[locale],
		availability: doc.availability?.[locale] ?? null,
		timezone: doc.timezone,
		email: doc.email,
		githubUrl: doc.githubUrl,
		linkedinUrl: doc.linkedinUrl,
		portrait: doc.avatar === null ? null : media(doc.avatar),
		metaTitle: meta(doc.metaTitle, locale),
		metaDescription: meta(doc.metaDescription, locale)
	};
}

/** The experience with `period.end = null` and the latest start, if any. */
export function currentExperience(experiences: ExperienceDoc[]): ExperienceDoc | null {
	let current: ExperienceDoc | null = null;
	for (const doc of experiences) {
		if (doc.period.end === null && (current === null || doc.period.start > current.period.start))
			current = doc;
	}
	return current;
}

function toNowVM(experiences: ExperienceDoc[], locale: Locale): NowVM | null {
	const current = currentExperience(experiences);
	return current && { role: current.title[locale], company: current.company };
}

/** A legal-form suffix written after a comma (`Acme, Inc.`): part of the name, not an organization. */
const LEGAL_SUFFIX =
	/^(?:inc|llc|ltd|ltda|limited|s\.?\s?a|gmbh|corp|corporation|co|company|plc|eireli|me)\.?$/i;

/**
 * The organization an experience's `company` belongs to, normalized for counting: units are
 * written `Unit, Organization` (`GEDAE, UFPA`), so the last comma-separated part names it, legal
 * suffixes aside (`Acme, Inc.` is Acme).
 */
export function organizationOf(company: string): string {
	const parts = company
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part !== '' && !LEGAL_SUFFIX.test(part));
	return (parts.at(-1) ?? company.trim()).toLowerCase();
}

function toExperienceVMs(
	input: ExperienceLinks & { experiences: ExperienceDoc[] },
	locale: Locale,
	media: MediaResolver
): ExperienceVM[] {
	const links = caseStudiesByExperience(input, locale);
	return input.experiences.map((doc, i) => toExperienceVM(doc, locale, media, links[i]));
}

export function toResumeVM(input: ResumeInput, locale: Locale, media: MediaResolver): ResumeVM {
	return {
		profile: toProfileVM(input.profile, locale, media),
		now: toNowVM(input.experiences, locale),
		experiences: toExperienceVMs(input, locale, media),
		education: input.education.map((doc) => toEducationVM(doc, locale)),
		certifications: input.certifications.map((doc) => toCertificationVM(doc, locale)),
		skills: input.skills.map((doc) => toSkillGroupVM(doc, locale)),
		resumeLocales: input.resumeLocales
	};
}

export function toHomeVM(input: HomeInput, locale: Locale, media: MediaResolver): HomeVM {
	let earliest: YearMonth | null = null;
	for (const doc of input.experiences) {
		if (earliest === null || doc.period.start < earliest) earliest = doc.period.start;
	}
	return {
		profile: toProfileVM(input.profile, locale, media),
		now: toNowVM(input.experiences, locale),
		resumeLocales: input.resumeLocales,
		experiences: toExperienceVMs(input, locale, media),
		education: (input.education ?? []).map((doc) => toEducationVM(doc, locale)),
		featuredProjects: input.featured.map((doc) =>
			toProjectCardVM(
				doc,
				locale,
				media,
				(doc.experienceId && input.experienceById?.[doc.experienceId]) || null
			)
		),
		skills: input.skills.map((doc) => toSkillGroupVM(doc, locale)),
		testimonials: input.testimonials.map((doc) => toTestimonialVM(doc, locale, media)),
		stats: {
			since: earliest,
			companies: new Set(input.experiences.map((doc) => organizationOf(doc.company))).size,
			caseStudies: input.publishedProjectCount
		}
	};
}
