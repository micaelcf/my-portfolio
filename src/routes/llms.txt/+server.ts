import type { Config } from '@sveltejs/adapter-vercel';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import { llmsContent } from '#lib/server/content/discovery.ts';
import { llmsTxt } from '#lib/server/content/llms.ts';
import type { RequestHandler } from './$types';

/** ISR like the sitemap; `pathsFor` revalidates it when the profile, an experience or a project changes. */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

export const GET: RequestHandler = async () =>
	new Response(llmsTxt(await llmsContent(), ORIGIN), {
		headers: { 'content-type': 'text/plain; charset=utf-8' }
	});
