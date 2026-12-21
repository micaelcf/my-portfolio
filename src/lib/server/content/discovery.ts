import { eq, isNotNull, max } from 'drizzle-orm';
import type { EntryKind, ExperienceDoc, Locale, ProjectDoc } from '#lib/content/docs.ts';
import { LOCALES } from '#lib/content/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, resumeFile } from '#lib/server/db/schema.ts';
import { publishedOf, publishedProfile } from './public.ts';

// Read model of the machine-facing routes (sitemap lastmod, llms.txt, Markdown twins): published
// snapshots through `publishedOf`, with the publish timestamps the pages don't show.

export type DiscoveryProject = {
	doc: ProjectDoc;
	/** The linked published experience, for the company the page shows. */
	experience: ExperienceDoc | null;
	publishedAt: Date | null;
};

type Row<T> = { id: string; doc: T; publishedAt: Date | null };

function withExperience(
	projects: Row<ProjectDoc>[],
	experiences: Row<ExperienceDoc>[]
): DiscoveryProject[] {
	const byId = new Map(experiences.map((e) => [e.id, e.doc]));
	return projects.map(({ doc, publishedAt }) => ({
		doc,
		experience: doc.experienceId === null ? null : (byId.get(doc.experienceId) ?? null),
		publishedAt
	}));
}

/** Published projects in display order, or the one with `slug`, each with its linked experience. */
export async function discoveryProjects(slug?: string): Promise<DiscoveryProject[]> {
	const [projects, experiences] = await Promise.all([
		publishedOf('project', slug === undefined ? undefined : eq(entry.slug, slug)),
		publishedOf('experience')
	]);
	return withExperience(projects, experiences);
}

/** Everything `/llms.txt` lists; experiences are read once, for the current role and the links. */
export async function llmsContent() {
	const [profile, experiences, projects, resumeRows] = await Promise.all([
		publishedProfile(),
		publishedOf('experience'),
		publishedOf('project'),
		db.select({ locale: resumeFile.locale }).from(resumeFile)
	]);
	const present = new Set(resumeRows.map((r) => r.locale));
	return {
		profile,
		experiences: experiences.map((e) => e.doc),
		projects: withExperience(projects, experiences),
		resumeLocales: LOCALES.filter((locale): locale is Locale => present.has(locale))
	};
}

export type SitemapContent = {
	/** Display order; `lastmod`: the later publish of the project and of its linked experience. */
	projects: { slug: string; lastmod: Date | null }[];
	/** Latest `publishedAt` per kind, over published entries. */
	latest: Partial<Record<EntryKind, Date>>;
};

/** Published projects with their lastmod, and the latest publish per kind. */
export async function sitemapContent(): Promise<SitemapContent> {
	const [projects, experiences, latest] = await Promise.all([
		publishedOf('project'),
		publishedOf('experience'),
		db
			.select({ kind: entry.kind, at: max(entry.publishedAt) })
			.from(entry)
			.where(isNotNull(entry.published))
			.groupBy(entry.kind)
	]);
	const experienceAt = new Map(experiences.map((e) => [e.id, e.publishedAt]));
	return {
		projects: projects.map(({ doc, publishedAt }) => {
			const linked =
				doc.experienceId === null ? null : (experienceAt.get(doc.experienceId) ?? null);
			const lastmod =
				publishedAt && linked && linked > publishedAt ? linked : (publishedAt ?? linked);
			return { slug: doc.slug, lastmod };
		}),
		latest: Object.fromEntries(latest.flatMap((r) => (r.at ? [[r.kind, r.at]] : [])))
	};
}
