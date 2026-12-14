import { listEntries } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	rows: await listEntries({ kind: 'certification' })
});
