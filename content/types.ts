/**
 * The real portfolio content, as files: what `scripts/seed.ts` loads into a fresh database (dev) and
 * what `scripts/content-import.ts` loads into an empty production database. Docs are the
 * `DocByKind` shapes with two changes only: media fields name a file under `content/media/`
 * instead of an uploaded asset id, and cross-entry links use stable keys instead of entry ids.
 * Every doc must pass the publish gate (`completeness`) once resolved.
 */
import type {
	CertificationDoc,
	EducationDoc,
	ExperienceDoc,
	Localized,
	ProfileDoc,
	ProjectDoc,
	SkillGroupDoc,
	TestimonialDoc
} from '#lib/content/docs.ts';

/** An image under `content/media/` (path relative to it) plus its alt text in both locales. */
export type ContentMedia = { file: string; alt: Localized<string> };

export type ProfileContent = Omit<ProfileDoc, 'avatar'> & { avatar: ContentMedia };

export type ExperienceContent = Omit<ExperienceDoc, 'companyLogo'> & {
	/** Stable key projects use to link to this role (e.g. `starti`). */
	key: string;
	companyLogo: ContentMedia | null;
};

export type ProjectContent = Omit<ProjectDoc, 'cover' | 'gallery' | 'experienceId' | 'body'> & {
	/** `ExperienceContent.key` of the role this was built in, or null for own work. */
	experience: string | null;
	featured: boolean;
	cover: ContentMedia | null;
	gallery: ContentMedia[];
	/** Read from `content/projects/<slug>.en.md` and `content/projects/<slug>.pt-BR.md`. */
	body?: never;
};

export type EducationContent = EducationDoc;
export type CertificationContent = CertificationDoc;
export type SkillGroupContent = SkillGroupDoc;
export type TestimonialContent = Omit<TestimonialDoc, 'avatar'> & { avatar: ContentMedia | null };
