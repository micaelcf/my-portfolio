import { ORIGIN } from '$app/env/private';
import { toProjectCardVM } from '#lib/content/view-models.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import {
	listProjects,
	ogImages,
	publishedProfile,
	resolverFromIndex
} from '#lib/server/content/public.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [{ docs, mediaIndex, experienceById }, og, profile] = await Promise.all([
		listProjects(),
		ogImages({ kind: 'profile' }),
		publishedProfile()
	]);
	const media = resolverFromIndex(mediaIndex);
	return {
		projects: docs.map((doc) =>
			toProjectCardVM(
				doc,
				locale,
				media,
				(doc.experienceId && experienceById[doc.experienceId]) || null
			)
		),
		/** The author's name: page title and structured data. */
		authorName: profile.name,
		ogImage: og?.[locale] ?? null,
		origin: ORIGIN
	};
};
