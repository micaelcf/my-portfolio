import { ORIGIN } from '$app/env/private';
import { toHomeVM } from '#lib/content/view-models.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import { getHomeData, ogImages, resolverFromIndex } from '#lib/server/content/public.ts';
import type { PageServerLoad } from './$types';

/** The whole home page from one data call (RF-055); no client fetches for content. */
export const load: PageServerLoad = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [{ mediaIndex, ...input }, og] = await Promise.all([
		getHomeData(),
		ogImages({ kind: 'profile' })
	]);
	return {
		vm: toHomeVM(input, locale, resolverFromIndex(mediaIndex)),
		ogImage: og?.[locale] ?? null,
		origin: ORIGIN
	};
};
