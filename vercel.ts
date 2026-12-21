// Vercel project configuration, evaluated at build time (https://vercel.com/docs/project-configuration/vercel-ts).
// Plain `vercel.json` properties; the optional `@vercel/config` package only adds types and helpers.

/// <reference types="node" />

const origin = process.env.ORIGIN ? new URL(process.env.ORIGIN) : null;

/**
 * Production builds only: any host other than ORIGIN's (the project's `*.vercel.app` aliases, the
 * deployment's own URL) answers 308 to the same path on ORIGIN; the query string passes through.
 * It runs at the CDN, before the ISR cache. In the app it would only run on a cache miss (cached
 * alias hits never reach it), and the 308 could be stored in the path's ISR entry that every host
 * shares, redirecting ORIGIN to itself. `missing` with `eq` keeps ORIGIN's own host out exactly.
 * Previews build with VERCEL_ENV=preview and keep their own URLs.
 */
const canonicalHost =
	process.env.VERCEL_ENV === 'production' && origin
		? [
				{
					source: '/:path*',
					missing: [{ type: 'host', value: { eq: origin.host } }],
					destination: `${origin.origin}/:path*`,
					permanent: true
				}
			]
		: [];

/**
 * Every build: the hreflang codes guessed as URL prefixes, `/en/*` → the unprefixed path and
 * `/pt-BR/*` → `/pt/*`. At the CDN for the same reason: every page route is ISR with
 * `allowQuery: []`, so a 308 from the app would be cached per path with the query dropped.
 * `source` is a path-to-regexp pattern whose params take a regex (the `/:path((?!uk/).*)` example
 * in https://vercel.com/docs/routing/redirects/configuration-redirects); no case-insensitive
 * flag is documented, so the classes spell out each case. The request's query string passes
 * through to the destination (same page, "Redirect based on a query string"). An empty segment never matches
 * `:path+`, so `/en//evil.com` can't become a protocol-relative `Location`.
 * src/hooks.server.ts keeps the same redirects for local dev.
 */
const EN = ':prefix([eE][nN])';
const PT_BR = ':prefix([pP][tT]-[bB][rR])';
const localeAliases = [
	{ source: `/${EN}`, destination: '/', permanent: true },
	{ source: `/${EN}/:path+`, destination: '/:path+', permanent: true },
	{ source: `/${PT_BR}`, destination: '/pt', permanent: true },
	{ source: `/${PT_BR}/:path+`, destination: '/pt/:path+', permanent: true }
];

export const config = {
	redirects: [...canonicalHost, ...localeAliases]
};
