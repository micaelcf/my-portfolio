import { error } from '@sveltejs/kit';
import { getEntry, listEntries } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const entry = await getEntry({ id: params.id });
	if (entry.kind !== 'project') error(404, 'Not found');
	const rows = await listEntries({ kind: 'experience' });
	const experiences = await Promise.all(
		rows.map(async ({ id, label }) => {
			const experience = await getEntry({ id });
			return {
				id,
				label,
				published: experience.kind === 'experience' ? experience.published : null
			};
		})
	);
	return { entry, experiences };
};
