import { error } from '@sveltejs/kit';
import { getEntry } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const entry = await getEntry({ id: params.id });
	if (entry.kind !== 'certification') error(404, 'Not found');
	return { entry };
};
