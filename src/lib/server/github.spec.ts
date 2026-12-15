import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { githubLogin, githubStatsResponse } from './github.ts';

const t = vi.hoisted(() => ({ token: undefined as string | undefined, githubUrl: '' }));
vi.mock('$app/env/private', () => ({
	get GITHUB_TOKEN() {
		return t.token;
	}
}));
vi.mock('#lib/server/content/public.ts', () => ({
	publishedProfile: () => Promise.resolve({ ...fixtureDoc('profile'), githubUrl: t.githubUrl })
}));

const TOKEN = 'ghp_secretToken0123456789';

function graphql(contributions: number, publicRepos: number) {
	return Response.json({
		data: {
			user: {
				contributionsCollection: { contributionCalendar: { totalContributions: contributions } },
				repositories: { totalCount: publicRepos }
			}
		}
	});
}

type Call = { url: string; init: RequestInit };

function upstream(respond: () => Response | Promise<Response>) {
	const calls: Call[] = [];
	const fetchFn: typeof fetch = (input, init = {}) => {
		calls.push({ url: input instanceof Request ? input.url : input.toString(), init });
		return Promise.resolve(respond());
	};
	return { calls, fetchFn };
}

async function expectUnavailable(res: Response) {
	expect(res.status).toBe(503);
	expect(res.headers.get('cache-control')).toBe('no-store');
	const body: unknown = await res.json();
	expect(body).not.toHaveProperty('contributions');
	expect(JSON.stringify(body)).not.toContain(TOKEN);
}

const ENDPOINT = new URL('https://micaelcf.test/api/github');
const MIN = 60_000;
let clock = Date.UTC(2026, 11, 14, 12, 0, 0);

beforeEach(() => {
	t.token = TOKEN;
	t.githubUrl = 'https://github.com/micaelcf';
	// Each test starts past the previous one's in-process memo.
	clock += 10 * MIN;
	vi.useFakeTimers({ toFake: ['Date'], now: clock });
});
afterEach(() => {
	vi.useRealTimers();
});

describe('GET /api/github', () => {
	it('returns the contribution and public repository counts with a shared cache header', async () => {
		const { calls, fetchFn } = upstream(() => graphql(1234, 42));
		const res = await githubStatsResponse(ENDPOINT, fetchFn);

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ contributions: 1234, publicRepos: 42 });
		expect(res.headers.get('cache-control')).toBe(
			'public, s-maxage=600, stale-while-revalidate=3600'
		);
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe('https://api.github.com/graphql');
		expect(calls[0].init.method).toBe('POST');
	});

	it('sends the token as a bearer and asks for the login from the published profile', async () => {
		t.githubUrl = 'https://github.com/Someone-Else/';
		const { calls, fetchFn } = upstream(() => graphql(1, 1));
		await githubStatsResponse(ENDPOINT, fetchFn);

		const headers = new Headers(calls[0].init.headers);
		expect(headers.get('authorization')).toBe(`bearer ${TOKEN}`);
		const raw = calls[0].init.body;
		const body: unknown = JSON.parse(typeof raw === 'string' ? raw : '{}');
		expect(body).toMatchObject({ variables: { login: 'Someone-Else' } });
		expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
	});

	it('is unavailable without a token and never calls GitHub', async () => {
		t.token = undefined;
		const { calls, fetchFn } = upstream(() => graphql(1, 1));
		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		expect(calls).toHaveLength(0);
	});

	it('is unavailable when the profile has no GitHub URL', async () => {
		t.githubUrl = '';
		const { calls, fetchFn } = upstream(() => graphql(1, 1));
		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		expect(calls).toHaveLength(0);
	});

	it.each([
		['an HTTP error', () => new Response('bad credentials', { status: 401 })],
		[
			'GraphQL errors',
			() => Response.json({ data: { user: null }, errors: [{ message: 'Could not resolve' }] })
		],
		['a non-JSON body', () => new Response('<html>', { status: 200 })]
	])('is unavailable when GitHub answers with %s', async (_label, respond) => {
		const { calls, fetchFn } = upstream(respond);
		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		expect(calls).toHaveLength(1);
	});

	it('is unavailable when the request fails or times out', async () => {
		let attempts = 0;
		const fetchFn: typeof fetch = () => {
			attempts++;
			return Promise.reject(new DOMException('timed out', 'TimeoutError'));
		};
		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		expect(attempts).toBe(1);
	});

	it.each(['?v=1', '?', '?login=someone&_=123'])(
		'redirects %s to the bare endpoint without calling GitHub',
		async (search) => {
			const { calls, fetchFn } = upstream(() => graphql(1, 1));
			const res = await githubStatsResponse(new URL(`${ENDPOINT.href}${search}`), fetchFn);

			expect(res.status).toBe(308);
			expect(res.headers.get('location')).toBe('/api/github');
			expect(res.headers.get('cache-control')).toMatch(/^public, /);
			expect(calls).toHaveLength(0);
		}
	);

	it('shares one GitHub call per minute across requests, in flight or done', async () => {
		const { calls, fetchFn } = upstream(() => graphql(7, 3));

		const parallel = await Promise.all([
			githubStatsResponse(ENDPOINT, fetchFn),
			githubStatsResponse(ENDPOINT, fetchFn)
		]);
		vi.setSystemTime(clock + MIN - 1);
		const later = await githubStatsResponse(ENDPOINT, fetchFn);

		expect(calls).toHaveLength(1);
		for (const res of [...parallel, later]) {
			expect(await res.json()).toEqual({ contributions: 7, publicRepos: 3 });
		}

		vi.setSystemTime(clock + MIN);
		await githubStatsResponse(ENDPOINT, fetchFn);
		expect(calls).toHaveLength(2);
	});

	it('does not call GitHub again for a minute after a failure', async () => {
		const { calls, fetchFn } = upstream(() => new Response('rate limited', { status: 403 }));

		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		vi.setSystemTime(clock + 30_000);
		await expectUnavailable(await githubStatsResponse(ENDPOINT, fetchFn));
		expect(calls).toHaveLength(1);
	});

	it('calls GitHub again at once when the profile login changes', async () => {
		const { calls, fetchFn } = upstream(() => graphql(1, 1));
		await githubStatsResponse(ENDPOINT, fetchFn);
		t.githubUrl = 'https://github.com/someone-else';
		await githubStatsResponse(ENDPOINT, fetchFn);
		expect(calls).toHaveLength(2);
	});
});

describe('githubLogin', () => {
	it('takes the login from a github.com profile URL only', () => {
		expect(githubLogin('https://github.com/micaelcf')).toBe('micaelcf');
		expect(githubLogin('https://www.github.com/micaelcf/')).toBe('micaelcf');
		expect(githubLogin('https://github.com/micaelcf/repo')).toBeNull();
		expect(githubLogin('https://gitlab.com/micaelcf')).toBeNull();
		expect(githubLogin('')).toBeNull();
	});
});
