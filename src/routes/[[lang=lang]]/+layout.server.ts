import { BYPASS_TOKEN } from '$app/env/private';
import type { Config } from '@sveltejs/adapter-vercel';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import type { LayoutServerLoad } from './$types';

/** Every public page is ISR-cached until revalidated on publish (Q4, boundaries.md). */
export const config: Config = {
	isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] }
};

export const load: LayoutServerLoad = ({ params }) => ({ locale: segmentToLocale(params.lang) });
