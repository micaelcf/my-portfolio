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

export const config = {
	redirects: canonicalHost
};
