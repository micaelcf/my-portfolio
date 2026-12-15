import { error } from '@sveltejs/kit';
import { segmentToLocale } from '#lib/i18n/locale.ts';
import { currentResume } from '#lib/server/media/resume.ts';
import type { RequestHandler } from './$types';

/**
 * Stable alias for the locale's latest résumé upload. Not ISR (endpoints do not inherit the
 * layout `config`), and `no-store` so no cache keeps pointing at a superseded PDF.
 */
export const GET: RequestHandler = async ({ params }) => {
	const resume = await currentResume(segmentToLocale(params.lang));
	if (!resume) error(404, 'Not found');
	return new Response(null, {
		status: 302,
		headers: { location: `/media/${resume.hash}.pdf`, 'cache-control': 'no-store' }
	});
};
