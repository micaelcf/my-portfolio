import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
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

beforeEach(() => {
	t.token = TOKEN;
	t.githubUrl = 'https://github.com/micaelcf';
});

describe('GET /api/github', () => {
	it('returns the contribution and public repository counts with a shared cache header', async () => {
		const { calls, fetchFn } = upstream(() => graphql(1234, 42));
		const res = await githubStatsResponse(fetchFn);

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
		await githubStatsResponse(fetchFn);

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
		await expectUnavailable(await githubStatsResponse(fetchFn));
		expect(calls).toHaveLength(0);
	});

	it('is unavailable when the profile has no GitHub URL', async () => {
		t.githubUrl = '';
		const { calls, fetchFn } = upstream(() => graphql(1, 1));
		await expectUnavailable(await githubStatsResponse(fetchFn));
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
		await expectUnavailable(await githubStatsResponse(fetchFn));
		expect(calls).toHaveLength(1);
	});

	it('is unavailable when the request fails or times out', async () => {
		let attempts = 0;
		const fetchFn: typeof fetch = () => {
			attempts++;
			return Promise.reject(new DOMException('timed out', 'TimeoutError'));
		};
		await expectUnavailable(await githubStatsResponse(fetchFn));
		expect(attempts).toBe(1);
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
