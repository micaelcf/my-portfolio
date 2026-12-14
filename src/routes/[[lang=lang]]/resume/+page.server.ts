import { ORIGIN } from '$app/env/private';
import { toResumeVM } from '#lib/content/view-models.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import { getResumeData, ogImages, resolverFromIndex } from '#lib/server/content/public.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [{ mediaIndex, ...input }, og] = await Promise.all([
		getResumeData(),
		ogImages({ kind: 'profile' })
	]);
	return {
		vm: toResumeVM(input, locale, resolverFromIndex(mediaIndex)),
		ogImage: og?.[locale] ?? null,
		origin: ORIGIN
	};
};
