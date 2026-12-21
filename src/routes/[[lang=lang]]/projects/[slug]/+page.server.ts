import { error } from '@sveltejs/kit';
import { ORIGIN } from '$app/env/private';
import { relatedCaseStudies, toProjectPageVM } from '#lib/content/view-models.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import {
	bodyImagesFromIndex,
	getProjectBySlug,
	ogImages,
	publishedProfile,
	resolverFromIndex
} from '#lib/server/content/public.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [found, og, profile] = await Promise.all([
		getProjectBySlug(params.slug),
		ogImages({ kind: 'project', slug: params.slug }),
		publishedProfile()
	]);
	if (!found) error(404, 'Not found');
	const { doc, experience, publishedAt, caseStudies, mediaIndex } = found;
	return {
		vm: toProjectPageVM(
			doc,
			locale,
			resolverFromIndex(mediaIndex),
			experience,
			bodyImagesFromIndex(mediaIndex),
			publishedAt
		),
		related: relatedCaseStudies(caseStudies, doc.slug, locale),
		/** The author's name: byline, title suffix and structured data. */
		authorName: profile.name,
		ogImage: og?.[locale] ?? null,
		origin: ORIGIN
	};
};
