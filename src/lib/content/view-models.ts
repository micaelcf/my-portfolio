import type {
	CertificationDoc,
	EducationDoc,
	ExperienceDoc,
	Locale,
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
};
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
};

export type HomeVM = {
	profile: ProfileVM;
	now: { role: string; company: string } | null; // experience with period.end = null, latest start
	resumeLocales: Locale[]; // locales with a resume_file row
	experiences: ExperienceVM[]; // position asc, then start desc
	featuredProjects: ProjectCardVM[]; // featured = true, position asc
	skills: SkillGroupVM[];
	testimonials: TestimonialVM[]; // published, position asc
	stats: HomeStatsVM;
};
/** The Now strip's static metrics, computed at render time (ISR). */
export type HomeStatsVM = {
	/** Whole years since the earliest experience start. */
	years: number;
	/** Distinct `company` values across published experiences. */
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
};

export type ResumeInput = {
	profile: ProfileDoc;
	experiences: ExperienceDoc[];
	education: EducationDoc[];
	certifications: CertificationDoc[];
	skills: SkillGroupDoc[];
	resumeLocales: Locale[];
};
export type ResumeVM = {
	profile: ProfileVM;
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

export function toProjectPageVM(
	doc: ProjectDoc,
	locale: Locale,
	media: MediaResolver,
	experience: ExperienceDoc | null,
	bodyImages?: BodyImageResolver
): ProjectPageVM {
	return {
		...toProjectCardVM(doc, locale, media, experience),
		metrics: doc.metrics.map((m) => ({ label: m.label[locale], value: m.value })),
		gallery: doc.gallery.flatMap((ref) => image(ref, locale, media) ?? []),
		bodyHtml: enhanceMediaImages(renderMarkdown(doc.body[locale], locale), bodyImages)
	};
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
		return (
			`<picture>` +
			`<source type="image/avif" srcset="${resolved.srcset.avif}" sizes="${BODY_SIZES}">` +
			`<source type="image/webp" srcset="${resolved.srcset.webp}" sizes="${BODY_SIZES}">` +
			`${img}</picture>`
		);
	});
}

export function toExperienceVM(
	doc: ExperienceDoc,
	locale: Locale,
	media: MediaResolver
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
		stack: doc.stack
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
		portrait: doc.avatar === null ? null : media(doc.avatar)
	};
}

export function toResumeVM(input: ResumeInput, locale: Locale, media: MediaResolver): ResumeVM {
	return {
		profile: toProfileVM(input.profile, locale, media),
		experiences: input.experiences.map((doc) => toExperienceVM(doc, locale, media)),
		education: input.education.map((doc) => toEducationVM(doc, locale)),
		certifications: input.certifications.map((doc) => toCertificationVM(doc, locale)),
		skills: input.skills.map((doc) => toSkillGroupVM(doc, locale)),
		resumeLocales: input.resumeLocales
	};
}

/** Whole years from `start` (`YYYY-MM`) to `today`'s month, in UTC. */
function yearsSince(start: YearMonth, today: Date): number {
	const months =
		today.getUTCFullYear() * 12 +
		today.getUTCMonth() -
		(Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1);
	return Math.max(0, Math.floor(months / 12));
}

export function toHomeVM(input: HomeInput, locale: Locale, media: MediaResolver): HomeVM {
	let current: ExperienceDoc | null = null;
	let earliest: YearMonth | null = null;
	for (const doc of input.experiences) {
		if (doc.period.end === null && (current === null || doc.period.start > current.period.start))
			current = doc;
		if (earliest === null || doc.period.start < earliest) earliest = doc.period.start;
	}
	return {
		profile: toProfileVM(input.profile, locale, media),
		now: current && { role: current.title[locale], company: current.company },
		resumeLocales: input.resumeLocales,
		experiences: input.experiences.map((doc) => toExperienceVM(doc, locale, media)),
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
			years: earliest === null ? 0 : yearsSince(earliest, new Date()),
			companies: new Set(input.experiences.map((doc) => doc.company)).size,
			caseStudies: input.publishedProjectCount
		}
	};
}
