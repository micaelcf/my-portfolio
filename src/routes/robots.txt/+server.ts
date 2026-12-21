import { ORIGIN } from '$app/env/private';
import type { RequestHandler } from './$types';

/**
 * Crawl everything public, AI search, AI answers and AI training included (Content-Signal states
 * that preference for every bot in the one `*` group); keep the backoffice and API out; point at
 * the sitemap.
 */
export const GET: RequestHandler = () =>
	new Response(
		[
			'User-agent: *',
			'Content-Signal: search=yes, ai-input=yes, ai-train=yes',
			'Allow: /',
			'Disallow: /admin',
			'Disallow: /api/',
			'',
			`Sitemap: ${new URL('/sitemap.xml', ORIGIN).href}`,
			''
		].join('\n'),
		{ headers: { 'content-type': 'text/plain; charset=utf-8' } }
	);
