import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { gonePathsFor, pathsFor, revalidate, type Change } from './revalidate.ts';

const TOKEN = 'bypass-token-'.padEnd(40, 'x');
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
// pathsFor/revalidate never touch the DB; only revalidateAll reads published slugs.
vi.mock('#lib/server/db/index.ts', () => ({ db: {} }));

const sorted = (paths: string[]) => [...paths].sort();

/** An ISR page in both locales, each with the `__data.json` twin adapter-vercel caches separately. */
function page(en: string): string[] {
	if (en === '/') return ['/', '/__data.json', '/pt', '/pt/__data.json'];
	return [en, `${en}/__data.json`, `/pt${en}`, `/pt${en}/__data.json`];
}

const ENDPOINTS = ['/sitemap.xml'];

/** Every page path in the set is revalidated together with its data twin (F-02). */
function expectDataTwins(paths: string[]) {
	for (const path of paths) {
		if (ENDPOINTS.includes(path) || path.endsWith('/__data.json')) continue;
		const twin = path === '/' ? '/__data.json' : `${path}/__data.json`;
		expect(paths.includes(twin), `pathsFor: ${path} revalidated without its __data.json`).toBe(
			true
		);
	}
	for (const endpoint of ENDPOINTS) expect(paths).not.toContain(`${endpoint}/__data.json`);
}

function expectExactly(change: Change, expected: string[]) {
	const paths = pathsFor(change);
	expect(new Set(paths).size).toBe(paths.length);
	expect(sorted(paths)).toEqual(sorted(expected));
	expectDataTwins(paths);
}

describe('pathsFor paths', () => {
	it('project: home, list, its page in both locales, and the sitemap once', () => {
		const expected = [...page('/'), ...page('/projects'), ...page('/projects/dns'), '/sitemap.xml'];
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: null }, expected);
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: 'dns' }, expected);
	});

	it('project: the previous slug on slug change', () => {
		expectExactly({ kind: 'project', slug: 'new', previousSlug: 'old' }, [
			...page('/'),
			...page('/projects'),
			...page('/projects/new'),
			...page('/projects/old'),
			'/sitemap.xml'
		]);
	});

	it('experience: home, project list, resume, and the linked project pages', () => {
		expectExactly({ kind: 'experience', projectSlugs: ['a', 'b'] }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...page('/projects/a'),
			...page('/projects/b')
		]);
		expectExactly({ kind: 'experience' }, [...page('/'), ...page('/projects'), ...page('/resume')]);
	});

	it.each(['education', 'certification', 'skill_group'] as const)('%s: home and resume', (kind) => {
		expectExactly({ kind }, [...page('/'), ...page('/resume')]);
	});

	it('testimonial: the home page only, in both locales', () => {
		expectExactly({ kind: 'testimonial' }, page('/'));
	});

	it('profile: every public path', () => {
		expectExactly({ kind: 'profile', projectSlugs: ['a'] }, [
			...page('/'),
			...page('/projects'),
			...page('/resume'),
			...page('/projects/a'),
			'/sitemap.xml'
		]);
	});

	it('paths expected to disappear: the unpublished project, or the previous slug', () => {
		expect(sorted(gonePathsFor({ kind: 'project', slug: 'dns', unpublished: true }))).toEqual(
			sorted(page('/projects/dns'))
		);
		expect(sorted(gonePathsFor({ kind: 'project', slug: 'new', previousSlug: 'old' }))).toEqual(
			sorted(page('/projects/old'))
		);
		expect(gonePathsFor({ kind: 'project', slug: 'dns', previousSlug: 'dns' })).toEqual([]);
		expect(gonePathsFor({ kind: 'project', slug: 'dns', previousSlug: null })).toEqual([]);
		expect(gonePathsFor({ kind: 'experience', unpublished: true })).toEqual([]);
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

	it('sends nothing outside Vercel', async () => {
		vi.stubEnv('VERCEL', undefined);
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		expect(await revalidate(['/', '/pt'])).toEqual({ failed: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
