import { getEntry, listEntries } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

/** The profile is a singleton; before it exists the page offers to create it. */
export const load: PageServerLoad = async () => {
	const [row] = await listEntries({ kind: 'profile' });
	if (!row) return { entry: null };
	const entry = await getEntry({ id: row.id });
	return { entry: entry.kind === 'profile' ? entry : null };
};
