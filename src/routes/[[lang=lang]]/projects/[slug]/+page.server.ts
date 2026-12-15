import { error } from '@sveltejs/kit';
import { ORIGIN } from '$app/env/private';
import { toProjectPageVM } from '#lib/content/view-models.ts';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import {
	bodyImagesFromIndex,
	getProjectBySlug,
	ogImages,
	resolverFromIndex
} from '#lib/server/content/public.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const locale = segmentToLocale(params.lang);
	const [found, og] = await Promise.all([
		getProjectBySlug(params.slug),
		ogImages({ kind: 'project', slug: params.slug })
	]);
	if (!found) error(404, 'Not found');
	const { doc, experience, mediaIndex } = found;
	return {
		vm: toProjectPageVM(
			doc,
			locale,
			resolverFromIndex(mediaIndex),
			experience,
			bodyImagesFromIndex(mediaIndex)
		),
		ogImage: og?.[locale] ?? null,
		origin: ORIGIN
	};
};
