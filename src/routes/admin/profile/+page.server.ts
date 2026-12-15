import { LOCALES } from '#lib/i18n/locale.ts';
import { experienceOptions, getEntry, listEntries } from '#lib/remote/admin-content.remote.ts';
import { getResumes } from '#lib/remote/admin-media.remote.ts';
import type { PageServerLoad } from './$types';

/**
 * The profile is a singleton; before it exists the page offers to create it. The preview maps the
 * draft with the published experiences, résumé locales and published project count, as the home
 * page does.
 */
export const load: PageServerLoad = async () => {
	const [rows, experiences, resumes, projects] = await Promise.all([
		listEntries({ kind: 'profile' }),
		experienceOptions(),
		getResumes(),
		listEntries({ kind: 'project' })
	]);
	const home = {
		experiences: experiences.flatMap((e) => (e.published ? [e.published] : [])),
		resumeLocales: LOCALES.filter((locale) => resumes[locale] !== null),
		// Draft-only projects have no public version; `changed` ones are live with pending edits.
		publishedProjectCount: projects.filter((p) => p.status !== 'draft').length
	};
	const [row] = rows;
	if (!row) return { entry: null, home };
	const entry = await getEntry({ id: row.id });
	return { entry: entry.kind === 'profile' ? entry : null, home };
};
