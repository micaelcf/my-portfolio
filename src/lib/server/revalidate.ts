import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import type { EntryKind } from '#lib/content/docs.ts';
import { publishedProjectSlugs } from '#lib/server/content/public.ts';

export type Change = {
	kind: EntryKind;
	slug?: string | null;
	previousSlug?: string | null;
	/**
	 * Published project pages that also render this change: the projects linked to an
	 * experience, or every published project for the profile. The caller reads them from the DB.
	 */
	projectSlugs?: string[];
};

const TIMEOUT_MS = 10_000;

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
			base.push('/resume', ...projectPages);
			break;
		case 'education':
		case 'certification':
		case 'skill_group':
			base.push('/resume');
			break;
		case 'profile':
			base.push('/projects', '/resume', ...projectPages);
			break;
	}
	const paths = base.flatMap((path) => [path, path === '/' ? '/pt' : `/pt${path}`]);
	if (change.kind === 'project' || change.kind === 'profile') paths.push('/sitemap.xml');
	return [...new Set(paths)];
}

/**
 * `HEAD {ORIGIN}{path}` with the ISR bypass token, in parallel, 10 s each. Returns the paths that
 * answered non-2xx, failed or timed out. A no-op outside Vercel.
 */
export async function revalidate(paths: string[]): Promise<{ failed: string[] }> {
	if (!process.env.VERCEL) return { failed: [] };
	const results = await Promise.all(
		paths.map(async (path) => {
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
			try {
				const response = await fetch(new URL(path, ORIGIN), {
					method: 'HEAD',
					headers: { 'x-prerender-revalidate': BYPASS_TOKEN },
					signal: controller.signal
				});
				return response.ok ? null : path;
			} catch {
				return path;
			} finally {
				clearTimeout(timer);
			}
		})
	);
	return { failed: results.filter((path) => path !== null) };
}

/** Manual recovery: every public path, including every published project page. */
export async function revalidateAll(): Promise<{ failed: string[] }> {
	return revalidate(pathsFor({ kind: 'profile', projectSlugs: await publishedProjectSlugs() }));
}
