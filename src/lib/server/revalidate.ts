import { inArray, sql } from 'drizzle-orm';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import type { EntryKind } from '#lib/content/docs.ts';
import { publishedProjectSlugs } from '#lib/server/content/public.ts';
import { db } from '#lib/server/db/index.ts';
import { revalidationPending } from '#lib/server/db/schema.ts';

export type Change = {
	kind: EntryKind;
	slug?: string | null;
	previousSlug?: string | null;
	/**
	 * Published project pages that also render this change: the projects linked to an
	 * experience, or every published project for the profile and for a project (each case study
	 * shows related ones). The caller reads them from the DB.
	 */
	projectSlugs?: string[];
	/** The entry was unpublished: its own page is expected to answer 404 from now on. */
	unpublished?: boolean;
};

export type RevalidateOptions = {
	/** Paths expected to disappear: a 404 there is the correct outcome, not a failure. */
	gone?: string[];
};

const TIMEOUT_MS = 10_000;

/**
 * Every page path in both locales, each followed by its `__data.json` twin: adapter-vercel caches
 * a page's data endpoint as a separate ISR entry, and client-side navigation reads only that one.
 */
export function localizedPages(paths: string[]): string[] {
	return paths.flatMap((path) => {
		const pt = path === '/' ? '/pt' : `/pt${path}`;
		return [path, dataPath(path), pt, dataPath(pt)];
	});
}

function dataPath(page: string): string {
	return page === '/' ? '/__data.json' : `${page}/__data.json`;
}

/** A case study's page in both locales with its data twins, plus its `.md` twins (no data twin). */
function projectPaths(slug: string): string[] {
	return [
		...localizedPages([`/projects/${slug}`]),
		`/projects/${slug}.md`,
		`/pt/projects/${slug}.md`
	];
}

/** Machine-readable listings of the case studies (`llms-full.txt` concatenates their twins). */
const LLMS = ['/llms.txt', '/llms-full.txt'];

/** ISR paths a change invalidates, in both locales (contract/boundaries.md `pathsFor`). */
export function pathsFor(change: Change): string[] {
	const projects = (change.projectSlugs ?? []).flatMap(projectPaths);
	const base = ['/'];
	// Every kind feeds a sitemap `lastmod` (the latest publish among what a page renders).
	const extra = ['/sitemap.xml'];
	switch (change.kind) {
		case 'project':
			// `/resume` lists the case studies under their experience; every case study shows
			// "Related case studies" picked by experience and display order.
			base.push('/projects', '/resume');
			if (change.slug) extra.push(...projectPaths(change.slug));
			if (change.previousSlug && change.previousSlug !== change.slug)
				extra.push(...projectPaths(change.previousSlug));
			extra.push(...projects, ...LLMS);
			break;
		case 'experience':
			// `/projects` cards, case studies, their twins and llms.txt show the linked company.
			base.push('/projects', '/resume');
			extra.push(...projects, ...LLMS);
			break;
		case 'education':
		case 'certification':
		case 'skill_group':
			base.push('/resume');
			break;
		case 'profile':
			// The twins name the author; llms.txt opens with the name and headline.
			base.push('/projects', '/resume');
			extra.push(...projects, ...LLMS);
			break;
		case 'testimonial':
			// Only the home page shows testimonials.
			break;
	}
	return [...new Set([...localizedPages(base), ...extra])];
}

/** The subset of `pathsFor(change)` expected to answer 404: the project page that went away. */
export function gonePathsFor(change: Change): string[] {
	if (change.kind !== 'project') return [];
	if (change.unpublished) return change.slug ? projectPaths(change.slug) : [];
	if (change.previousSlug && change.previousSlug !== change.slug)
		return projectPaths(change.previousSlug);
	return [];
}

/**
 * After a project reorder: everything that shows the display order (home, the list, `/resume`,
 * every case study's related ones, the sitemap and the llms files), given the published slugs.
 */
export function projectOrderPaths(slugs: string[]): string[] {
	return [
		...localizedPages(['/', '/projects', '/resume']),
		...slugs.flatMap(projectPaths),
		'/sitemap.xml',
		...LLMS
	];
}

/**
 * After a résumé upload: what links the résumé PDFs, which depend on the locales that have one
 * (`HomeVM.resumeLocales`, llms.txt).
 */
export const RESUME_LINK_PATHS = [...localizedPages(['/', '/resume']), '/llms.txt'];

/**
 * `HEAD {ORIGIN}{path}` with the ISR bypass token, in parallel, 10 s each. Returns the paths that
 * answered non-2xx (except a 404 on a `gone` path), failed or timed out, and logs them once.
 * Failed paths are kept in `revalidation_pending` for `revalidateAll`; a later success clears them.
 * A no-op outside Vercel.
 */
export async function revalidate(
	paths: string[],
	options: RevalidateOptions = {}
): Promise<{ failed: string[] }> {
	if (!process.env.VERCEL) return { failed: [] };
	const gone = new Set(options.gone);
	const unique = [...new Set(paths)];
	const results = await Promise.all(
		unique.map(async (path) => {
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
			try {
				const response = await fetch(new URL(path, ORIGIN), {
					method: 'HEAD',
					headers: { 'x-prerender-revalidate': BYPASS_TOKEN },
					signal: controller.signal
				});
				return response.ok || (response.status === 404 && gone.has(path)) ? null : path;
			} catch {
				return path;
			} finally {
				clearTimeout(timer);
			}
		})
	);
	const failed = results.filter((path) => path !== null);
	const succeeded = unique.filter((_, i) => results[i] === null);
	if (succeeded.length > 0)
		await db.delete(revalidationPending).where(inArray(revalidationPending.path, succeeded));
	if (failed.length > 0) {
		console.warn(`Revalidation failed for: ${failed.join(', ')}`);
		await db
			.insert(revalidationPending)
			.values(failed.map((path) => ({ path, gone: gone.has(path) })))
			.onConflictDoUpdate({
				target: revalidationPending.path,
				set: { gone: sql`excluded.gone`, failedAt: sql`now()` }
			});
	}
	return { failed };
}

/**
 * Manual recovery: every public path, including every published project page, plus every path
 * whose revalidation failed earlier. Those include retired project pages (unpublished or renamed)
 * that no published entry names any more; they may answer 404 unless the slug is public again.
 */
export async function revalidateAll(): Promise<{ failed: string[] }> {
	const [slugs, pending] = await Promise.all([
		publishedProjectSlugs(),
		db
			.select({ path: revalidationPending.path, gone: revalidationPending.gone })
			.from(revalidationPending)
	]);
	const live = new Set(pathsFor({ kind: 'profile', projectSlugs: slugs }));
	return revalidate([...live, ...pending.map(({ path }) => path)], {
		gone: pending.filter(({ path, gone }) => gone && !live.has(path)).map(({ path }) => path)
	});
}
