import { ORIGIN } from '$app/env/private';
import type { RequestHandler } from './$types';

/** Crawl everything public; keep the backoffice and API out; point at the sitemap. */
export const GET: RequestHandler = () =>
	new Response(
		`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${new URL('/sitemap.xml', ORIGIN).href}\n`,
		{ headers: { 'content-type': 'text/plain; charset=utf-8' } }
	);
