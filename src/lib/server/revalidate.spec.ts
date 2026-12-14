import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { pathsFor, revalidate, type Change } from './revalidate.ts';

vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
// pathsFor/revalidate never touch the DB; only revalidateAll reads published slugs.
vi.mock('#lib/server/db/index.ts', () => ({ db: {} }));

const sorted = (paths: string[]) => [...paths].sort();

function expectExactly(change: Change, expected: string[]) {
	const paths = pathsFor(change);
	expect(new Set(paths).size).toBe(paths.length);
	expect(sorted(paths)).toEqual(sorted(expected));
}

describe('pathsFor paths', () => {
	it('project: home, list, its page in both locales, and the sitemap once', () => {
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: null }, [
			'/',
			'/pt',
			'/projects',
			'/pt/projects',
			'/projects/dns',
			'/pt/projects/dns',
			'/sitemap.xml'
		]);
		expectExactly({ kind: 'project', slug: 'dns', previousSlug: 'dns' }, [
			'/',
			'/pt',
			'/projects',
			'/pt/projects',
			'/projects/dns',
			'/pt/projects/dns',
			'/sitemap.xml'
		]);
	});

	it('project: the previous slug on slug change', () => {
		expectExactly({ kind: 'project', slug: 'new', previousSlug: 'old' }, [
			'/',
			'/pt',
			'/projects',
			'/pt/projects',
			'/projects/new',
			'/pt/projects/new',
			'/projects/old',
			'/pt/projects/old',
			'/sitemap.xml'
		]);
	});

	it('experience: home, resume, and the linked project pages', () => {
		expectExactly({ kind: 'experience', projectSlugs: ['a', 'b'] }, [
			'/',
			'/pt',
			'/resume',
			'/pt/resume',
			'/projects/a',
			'/pt/projects/a',
			'/projects/b',
			'/pt/projects/b'
		]);
		expectExactly({ kind: 'experience' }, ['/', '/pt', '/resume', '/pt/resume']);
	});

	it.each(['education', 'certification', 'skill_group'] as const)('%s: home and resume', (kind) => {
		expectExactly({ kind }, ['/', '/pt', '/resume', '/pt/resume']);
	});

	it('profile: every public path', () => {
		expectExactly({ kind: 'profile', projectSlugs: ['a'] }, [
			'/',
			'/pt',
			'/projects',
			'/pt/projects',
			'/resume',
			'/pt/resume',
			'/projects/a',
			'/pt/projects/a',
			'/sitemap.xml'
		]);
	});
});

describe('revalidate requests', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
	});

	it('sends one HEAD per path with the bypass token and returns failures and timeouts', async () => {
		vi.stubEnv('VERCEL', '1');
		vi.useFakeTimers();
		const fetchMock = vi.fn((input: URL | string, init?: RequestInit) => {
			const path = new URL(String(input)).pathname;
			if (path === '/broken') return Promise.resolve(new Response(null, { status: 500 }));
			if (path === '/offline') return Promise.reject(new TypeError('fetch failed'));
			if (path === '/slow') {
				const { promise, reject } = Promise.withResolvers<Response>();
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
				return promise;
			}
			return Promise.resolve(new Response(null, { status: 200 }));
		});
		vi.stubGlobal('fetch', fetchMock);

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
			expect(new Headers(init?.headers).get('x-prerender-revalidate')).toBe(
				'bypass-token-'.padEnd(40, 'x')
			);
		}
	});

	it('sends nothing outside Vercel', async () => {
		vi.stubEnv('VERCEL', undefined);
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		expect(await revalidate(['/', '/pt'])).toEqual({ failed: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
