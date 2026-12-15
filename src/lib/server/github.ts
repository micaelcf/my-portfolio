import { json } from '@sveltejs/kit';
import { GITHUB_TOKEN } from '$app/env/private';
import * as v from 'valibot';
import { publishedProfile } from '#lib/server/content/public.ts';

// Live GitHub numbers for the home page's Now strip (`GET /api/github`). The login comes from the
// published profile only, never from the request, so the endpoint cannot be aimed at anyone else.

export type GithubStats = { contributions: number; publicRepos: number };

const GRAPHQL_URL = 'https://api.github.com/graphql';
const TIMEOUT_MS = 4_000;
const LOGIN = /^https:\/\/(?:www\.)?github\.com\/([a-z\d](?:[a-z\d-]{0,38}))\/?$/i;

// `contributionsCollection` without a range is the last year up to now: the profile's
// "N contributions in the last year", private ones included when the profile counts them.
const QUERY = `query ($login: String!) {
	user(login: $login) {
		contributionsCollection { contributionCalendar { totalContributions } }
		repositories(privacy: PUBLIC, ownerAffiliations: OWNER) { totalCount }
	}
}`;

const count = v.pipe(v.number(), v.integer(), v.minValue(0));
const response = v.object({
	data: v.object({
		user: v.object({
			contributionsCollection: v.object({
				contributionCalendar: v.object({ totalContributions: count })
			}),
			repositories: v.object({ totalCount: count })
		})
	})
});

export function githubLogin(url: string): string | null {
	return LOGIN.exec(url.trim())?.[1] ?? null;
}

/** Null when the request fails, times out, or GitHub answers with errors or an unknown login. */
export async function fetchGithubStats(
	login: string,
	token: string,
	fetchFn: typeof fetch
): Promise<GithubStats | null> {
	let res: Response;
	try {
		res = await fetchFn(GRAPHQL_URL, {
			method: 'POST',
			headers: {
				authorization: `bearer ${token}`,
				'content-type': 'application/json',
				'user-agent': 'micaelcf.tech'
			},
			body: JSON.stringify({ query: QUERY, variables: { login } }),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		return null;
	}
	if (!res.ok) {
		await res.body?.cancel();
		return null;
	}
	const parsed = v.safeParse(response, await res.json().catch(() => null));
	if (!parsed.success) return null;
	const { user } = parsed.output.data;
	return {
		contributions: user.contributionsCollection.contributionCalendar.totalContributions,
		publicRepos: user.repositories.totalCount
	};
}

const UNAVAILABLE = { status: 503, headers: { 'cache-control': 'no-store' } };
const MEMO_MS = 60_000;

/**
 * The last GitHub call of this instance, shared (in flight or done, failures included) by every
 * request for a minute, so neither CDN cache misses nor a failing GitHub multiply token calls.
 */
let memo: { login: string; at: number; stats: Promise<GithubStats | null> } | undefined;

/**
 * 200 with the stats, CDN-cached for 10 minutes (stale for an hour while it refreshes); 503
 * `no-store` without a token, without a GitHub login on the profile, or when GitHub fails.
 * Any query string gets a cacheable 308 to the bare path first: the CDN keys its cache by the
 * full URL, so `?anything` must not reach GitHub.
 */
export async function githubStatsResponse(url: URL, fetchFn: typeof fetch): Promise<Response> {
	if (url.href.includes('?')) {
		return new Response(null, {
			status: 308,
			headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' }
		});
	}
	if (!GITHUB_TOKEN) return json({ message: 'GitHub stats are not configured' }, UNAVAILABLE);
	const login = githubLogin((await publishedProfile()).githubUrl);
	let stats: GithubStats | null = null;
	if (login !== null) {
		const now = Date.now();
		if (memo?.login !== login || now - memo.at >= MEMO_MS) {
			memo = { login, at: now, stats: fetchGithubStats(login, GITHUB_TOKEN, fetchFn) };
		}
		stats = await memo.stats;
	}
	if (stats === null) return json({ message: 'GitHub stats are unavailable' }, UNAVAILABLE);
	return json(stats, {
		headers: { 'cache-control': 'public, s-maxage=600, stale-while-revalidate=3600' }
	});
}
