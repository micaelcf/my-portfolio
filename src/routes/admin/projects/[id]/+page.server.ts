import { error } from '@sveltejs/kit';
import { experienceOptions, getEntry } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const [entry, experiences] = await Promise.all([
		getEntry({ id: params.id }),
		experienceOptions()
	]);
	if (entry.kind !== 'project') error(404, 'Not found');
	return { entry, experiences };
};
