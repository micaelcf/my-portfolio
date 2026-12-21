import { and, asc, desc, eq, isNotNull, max, sql } from 'drizzle-orm';
import type { EntryKind, ExperienceDoc, Locale, ProjectDoc } from '#lib/content/docs.ts';
import { LOCALES } from '#lib/content/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, resumeFile } from '#lib/server/db/schema.ts';
import { publishedProfile } from './public.ts';

// Read model of the machine-facing routes (sitemap lastmod, llms.txt, Markdown twins): published
// snapshots only, with the publish timestamps the page read model doesn't need.

export type DiscoveryProject = {
	doc: ProjectDoc;
	/** The linked published experience, for the company the page shows. */
	experience: ExperienceDoc | null;
	publishedAt: Date | null;
};

/** Published experiences in display order (as `publishedOf('experience')` sorts them). */
async function publishedExperiences(): Promise<{ id: string; doc: ExperienceDoc }[]> {
	const rows = await db
		.select({ id: entry.id, doc: entry.published })
		.from(entry)
		.where(and(eq(entry.kind, 'experience'), isNotNull(entry.published)))
		.orderBy(
			asc(entry.position),
			desc(sql`${entry.published}->'period'->>'start'`),
			asc(entry.createdAt)
		);
	return rows as { id: string; doc: ExperienceDoc }[];
}

/** Published projects in display order, or the one with `slug`, each with its linked experience. */
export async function discoveryProjects(slug?: string): Promise<DiscoveryProject[]> {
	const [rows, experiences] = await Promise.all([
		db
			.select({ doc: entry.published, publishedAt: entry.publishedAt })
			.from(entry)
			.where(
				and(
					eq(entry.kind, 'project'),
					isNotNull(entry.published),
					slug === undefined ? undefined : eq(entry.slug, slug)
				)
			)
			.orderBy(asc(entry.position), asc(entry.createdAt)),
		publishedExperiences()
	]);
	const byId = new Map(experiences.map((e) => [e.id, e.doc]));
	return rows.map((row) => {
		const doc = row.doc as ProjectDoc;
		return {
			doc,
			experience: doc.experienceId === null ? null : (byId.get(doc.experienceId) ?? null),
			publishedAt: row.publishedAt
		};
	});
}

/** Everything `/llms.txt` lists. */
export async function llmsContent() {
	const [profile, experiences, projects, resumeRows] = await Promise.all([
		publishedProfile(),
		publishedExperiences(),
		discoveryProjects(),
		db.select({ locale: resumeFile.locale }).from(resumeFile)
	]);
	const present = new Set(resumeRows.map((r) => r.locale));
	return {
		profile,
		experiences: experiences.map((e) => e.doc),
		projects,
		resumeLocales: LOCALES.filter((locale): locale is Locale => present.has(locale))
	};
}

export type SitemapContent = {
	projects: { slug: string; publishedAt: Date | null }[];
	/** Latest `publishedAt` per kind, over published entries. */
	latest: Partial<Record<EntryKind, Date>>;
};

/** Published project slugs in display order with their publish time, and the latest per kind. */
export async function sitemapContent(): Promise<SitemapContent> {
	const [projects, latest] = await Promise.all([
		db
			.select({ slug: entry.slug, publishedAt: entry.publishedAt })
			.from(entry)
			.where(and(eq(entry.kind, 'project'), isNotNull(entry.published), isNotNull(entry.slug)))
			.orderBy(asc(entry.position), asc(entry.createdAt)),
		db
			.select({ kind: entry.kind, at: max(entry.publishedAt) })
			.from(entry)
			.where(isNotNull(entry.published))
			.groupBy(entry.kind)
	]);
	return {
		projects: projects.map((p) => ({ slug: p.slug as string, publishedAt: p.publishedAt })),
		latest: Object.fromEntries(latest.flatMap((r) => (r.at ? [[r.kind, r.at]] : [])))
	};
}
