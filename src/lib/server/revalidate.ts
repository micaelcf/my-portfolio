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
	 * experience, or every published project for the profile. The caller reads them from the DB.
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

/** ISR paths a change invalidates, in both locales (contract/boundaries.md `pathsFor`). */
export function pathsFor(change: Change): string[] {
	const projectPages = (change.projectSlugs ?? []).map((slug) => `/projects/${slug}`);
	const base = ['/'];
	switch (change.kind) {
		case 'project':
			base.push('/projects');
			if (change.slug) base.push(`/projects/${change.slug}`);
			if (change.previousSlug && change.previousSlug !== change.slug)
				base.push(`/projects/${change.previousSlug}`);
			break;
		case 'experience':
			// `/projects` cards show the linked company.
			base.push('/projects', '/resume', ...projectPages);
			break;
		case 'education':
		case 'certification':
		case 'skill_group':
			base.push('/resume');
			break;
		case 'profile':
			base.push('/projects', '/resume', ...projectPages);
			break;
		case 'testimonial':
			// Only the home page shows testimonials.
			break;
	}
	const paths = localizedPages(base);
	if (change.kind === 'project' || change.kind === 'profile') paths.push('/sitemap.xml');
	return [...new Set(paths)];
}

/** The subset of `pathsFor(change)` expected to answer 404: the project page that went away. */
export function gonePathsFor(change: Change): string[] {
	if (change.kind !== 'project') return [];
	if (change.unpublished) return change.slug ? localizedPages([`/projects/${change.slug}`]) : [];
	if (change.previousSlug && change.previousSlug !== change.slug)
		return localizedPages([`/projects/${change.previousSlug}`]);
	return [];
}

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
