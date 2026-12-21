import type { Config } from '@sveltejs/adapter-vercel';
import { BYPASS_TOKEN, ORIGIN } from '$app/env/private';
import { discoveryProjects } from '#lib/server/content/discovery.ts';
import { llmsFullTxt } from '#lib/server/content/llms.ts';
import { publishedProfile } from '#lib/server/content/public.ts';
import type { RequestHandler } from './$types';

/** ISR like `/llms.txt`, revalidated with it. */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

export const GET: RequestHandler = async () => {
	const [profile, projects] = await Promise.all([publishedProfile(), discoveryProjects()]);
	return new Response(llmsFullTxt(profile, projects, ORIGIN), {
		headers: { 'content-type': 'text/plain; charset=utf-8' }
	});
};
