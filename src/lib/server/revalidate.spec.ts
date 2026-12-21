import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, revalidationPending } from '#lib/server/db/schema.ts';
import type { TestDb } from '#lib/server/db/test-db.ts';
import {
	gonePathsFor,
	pathsFor,
	projectOrderPaths,
	RESUME_LINK_PATHS,
	revalidate,
	revalidateAll,
	type Change
} from './revalidate.ts';

const TOKEN = 'bypass-token-'.padEnd(40, 'x');
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
// `db` is the module client swapped for a throwaway database (see createTestDb): failed paths
// are kept in `revalidation_pending` and `revalidateAll` reads published slugs.
const h = vi.hoisted(() => ({ t: undefined as TestDb | undefined }));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/db/index.ts', async () => {
	const { createTestDb } = await import('#lib/server/db/test-db.ts');
	h.t = await createTestDb();
	return { db: h.t.db };
});

afterAll(async () => {
	await h.t?.close();
});

beforeEach(async () => {
	await db.delete(revalidationPending);
	await db.delete(entry);
});

const sorted = (paths: string[]) => [...paths].sort();

/** An ISR page in both locales, each with the `__data.json` twin adapter-vercel caches separately. */
function page(en: string): string[] {
	if (en === '/') return ['/', '/__data.json', '/pt', '/pt/__data.json'];
	return [en, `${en}/__data.json`, `/pt${en}`, `/pt${en}/__data.json`];
}

/** A case study: its page (with data twins) and its Markdown twins, in both locales. */
function project(slug: string): string[] {
	return [...page(`/projects/${slug}`), `/projects/${slug}.md`, `/pt/projects/${slug}.md`];
}

const SITEMAP = '/sitemap.xml';
const LLMS = ['/llms.txt', '/llms-full.txt'];

/** Every page path in the set is revalidated together with its data twin (F-02); endpoints never. */
function expectDataTwins(paths: string[]) {
	const endpoint = (path: string) => /\.(xml|txt|md)$/.test(path);
	for (const path of paths) {
		if (endpoint(path) || path.endsWith('/__data.json')) continue;
		const twin = path === '/' ? '/__data.json' : `${path}/__data.json`;
		expect(paths.includes(twin), `pathsFor: ${path} revalidated without its __data.json`).toBe(
			true
		);
	}
	for (const path of paths.filter(endpoint)) expect(paths).not.toContain(`${path}/__data.json`);
}

function expectExactly(change: Change, expected: string[]) {
	const paths = pathsFor(change);
	expect(new Set(paths).size).toBe(paths.length);
	expect(sorted(paths)).toEqual(sorted(expected));
	expectDataTwins(paths);
}

describe('pathsFor paths', () => {
	it('project: home, list, resume, every case study with twins, the sitemap and llms files once', () => {
		// `projectSlugs`: every published project (related case studies), its own slug included.
		const expected = [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...project('dns'),
			...project('other'),
			SITEMAP,
			...LLMS
		];
		const projectSlugs = ['dns', 'other'];
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: null, projectSlugs }, expected);
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: 'dns', projectSlugs }, expected);
	});

	it('project: the previous slug and its twins on slug change', () => {
		expectExactly({ kind: 'project', slug: 'new', previousSlug: 'old', projectSlugs: ['new'] }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...project('new'),
			...project('old'),
			SITEMAP,
			...LLMS
		]);
	});

	it('project unpublished: its own pages and every other case study', () => {
		const change: Change = { kind: 'project', slug: 'dns', unpublished: true, projectSlugs: ['a'] };
		expectExactly(change, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...project('dns'),
			...project('a'),
			SITEMAP,
			...LLMS
		]);
	});

	it('experience: home, project list, resume, the linked case studies and llms files', () => {
		expectExactly({ kind: 'experience', projectSlugs: ['a', 'b'] }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...project('a'),
			...project('b'),
			SITEMAP,
			...LLMS
		]);
		expectExactly({ kind: 'experience' }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			SITEMAP,
			...LLMS
		]);
	});

	it.each(['education', 'certification', 'skill_group'] as const)(
		'%s: home, resume and the sitemap lastmod',
		(kind) => {
			expectExactly({ kind }, [...page('/'), ...page('/resume'), SITEMAP]);
		}
	);

	it('testimonial: the home page in both locales and the sitemap lastmod', () => {
		expectExactly({ kind: 'testimonial' }, [...page('/'), SITEMAP]);
	});

	it('profile: every public path, Markdown twins and llms files included', () => {
		expectExactly({ kind: 'profile', projectSlugs: ['a'] }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...project('a'),
			SITEMAP,
			...LLMS
		]);
	});

	it('paths expected to disappear: the unpublished project, or the previous slug, with twins', () => {
		expect(sorted(gonePathsFor({ kind: 'project', slug: 'dns', unpublished: true }))).toEqual(
			sorted(project('dns'))
		);
		expect(sorted(gonePathsFor({ kind: 'project', slug: 'new', previousSlug: 'old' }))).toEqual(
			sorted(project('old'))
		);
		expect(gonePathsFor({ kind: 'project', slug: 'dns', previousSlug: 'dns' })).toEqual([]);
		expect(gonePathsFor({ kind: 'project', slug: 'dns', previousSlug: null })).toEqual([]);
		expect(gonePathsFor({ kind: 'experience', unpublished: true })).toEqual([]);
	});

	it('every gone path is also revalidated', () => {
		for (const change of [
			{ kind: 'project', slug: 'dns', unpublished: true },
			{ kind: 'project', slug: 'new', previousSlug: 'old' }
		] satisfies Change[]) {
			const paths = pathsFor(change);
			for (const gone of gonePathsFor(change)) expect(paths).toContain(gone);
		}
	});

	it('reorder refreshes everything showing the order; résumé upload the llms file too', () => {
		expect(sorted(projectOrderPaths(['a', 'b']))).toEqual(
			sorted([
				...page('/'),
				...page('/projects'),
				...page('/resume'),
				...project('a'),
				...project('b'),
				SITEMAP,
				...LLMS
			])
		);
		expect(sorted(RESUME_LINK_PATHS)).toEqual(
			sorted([...page('/'), ...page('/resume'), '/llms.txt'])
		);
	});
});

describe('revalidate requests', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	/** fetch stub answering by pathname: `status[path]`, `'offline'` rejects, `'hang'` waits for abort. */
	function stubFetch(status: Record<string, number | 'offline' | 'hang'>) {
		const fetchMock = vi.fn((input: URL | string, init?: RequestInit) => {
			const outcome = status[new URL(String(input)).pathname] ?? 200;
			if (outcome === 'offline') return Promise.reject(new TypeError('fetch failed'));
			if (outcome === 'hang') {
				const { promise, reject } = Promise.withResolvers<Response>();
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
				return promise;
			}
			return Promise.resolve(new Response(null, { status: outcome }));
		});
		vi.stubGlobal('fetch', fetchMock);
		return fetchMock;
	}

	it('sends one HEAD per path with the bypass token and returns failures and timeouts', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.useFakeTimers();
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetchMock = stubFetch({ '/broken': 500, '/offline': 'offline', '/slow': 'hang' });

		const paths = ['/', '/pt/projects', '/broken', '/offline', '/slow'];
		let settled = false;
		const pending = revalidate(paths).finally(() => (settled = true));

		await vi.advanceTimersByTimeAsync(9_999);
		expect(settled).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		const result = await pending;

		expect(sorted(result.failed)).toEqual(sorted(['/broken', '/offline', '/slow']));
		expect(fetchMock).toHaveBeenCalledTimes(paths.length);
		const urls = fetchMock.mock.calls.map(([input]) => String(input));
		expect(sorted(urls)).toEqual(sorted(paths.map((p) => `https://example.test${p}`)));
		for (const [, init] of fetchMock.mock.calls) {
			expect(init?.method).toBe('HEAD');
			expect(new Headers(init?.headers).get('x-prerender-revalidate')).toBe(TOKEN);
		}
	});

	it('accepts a 404 only on paths expected to disappear', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		stubFetch({ '/projects/old': 404, '/pt/projects/old': 500, '/projects/other': 404 });

		const result = await revalidate(['/', '/projects/old', '/pt/projects/old', '/projects/other'], {
			gone: ['/projects/old', '/pt/projects/old']
		});

		expect(sorted(result.failed)).toEqual(sorted(['/pt/projects/old', '/projects/other']));
	});

	it('logs the failed paths once per call, never the token', async () => {
		vi.stubEnv('VERCEL', '1');
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		stubFetch({ '/broken': 500, '/offline': 'offline' });

		await revalidate(['/', '/broken', '/offline']);

		expect(warn).toHaveBeenCalledTimes(1);
		const message = warn.mock.calls[0].map(String).join(' ');
		expect(message).toContain('/broken');
		expect(message).toContain('/offline');
		const logged = [...warn.mock.calls, ...error.mock.calls, ...log.mock.calls].flat().map(String);
		for (const line of logged) expect(line).not.toContain(TOKEN);

		warn.mockClear();
		await revalidate(['/']);
		expect(warn).not.toHaveBeenCalled();
	});

	it('revalidateAll replays a retired project page whose revalidation failed, until it succeeds', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const retired = page('/projects/old');
		stubFetch(Object.fromEntries(retired.map((path) => [path, 'offline'])));
		// The unpublish (or slug change) revalidation could not reach Vercel.
		expect(
			sorted((await revalidate([...page('/'), ...retired], { gone: retired })).failed)
		).toEqual(sorted(retired));

		// The slug is gone from `entry`; recovery still reaches the stale page, and a 404 is success.
		let fetchMock = stubFetch(Object.fromEntries(retired.map((path) => [path, 404])));
		expect(await revalidateAll()).toEqual({ failed: [] });
		const requested = fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname);
		for (const path of retired) expect(requested).toContain(path);

		// Resolved: the next recovery no longer requests it.
		fetchMock = stubFetch({});
		await revalidateAll();
		const again = fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname);
		for (const path of retired) expect(again).not.toContain(path);
	});

	it('revalidateAll keeps reporting a replayed path that still fails', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const retired = page('/projects/old');
		stubFetch(Object.fromEntries(retired.map((path) => [path, 500])));
		await revalidate(retired, { gone: retired });

		expect(sorted((await revalidateAll()).failed)).toEqual(sorted(retired));
		expect(sorted((await revalidateAll()).failed)).toEqual(sorted(retired));
	});

	it('revalidateAll expects a 2xx again from a retired page whose slug is published again', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const retired = page('/projects/old');
		stubFetch(Object.fromEntries(retired.map((path) => [path, 'offline'])));
		await revalidate(retired, { gone: retired });
		const doc = { ...fixtureDoc('project'), slug: 'old' };
		await db.insert(entry).values({ kind: 'project', slug: 'old', draft: doc, published: doc });

		stubFetch(Object.fromEntries(retired.map((path) => [path, 404])));
		expect(sorted((await revalidateAll()).failed)).toEqual(sorted(retired));
	});

	it('a later successful revalidation clears the earlier failure', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		// `/projects/x` failed while published, then its unpublish revalidated it fine (404).
		const pages = page('/projects/x');
		stubFetch(Object.fromEntries(pages.map((path) => [path, 500])));
		await revalidate(pages);
		stubFetch(Object.fromEntries(pages.map((path) => [path, 404])));
		expect(await revalidate(pages, { gone: pages })).toEqual({ failed: [] });

		const fetchMock = stubFetch({});
		expect(await revalidateAll()).toEqual({ failed: [] });
		const requested = fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname);
		for (const path of pages) expect(requested).not.toContain(path);
	});

	it('sends nothing outside Vercel', async () => {
		vi.stubEnv('VERCEL', undefined);
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		expect(await revalidate(['/', '/pt'])).toEqual({ failed: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
