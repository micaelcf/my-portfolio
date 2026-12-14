import { dashboard } from '#lib/remote/admin-content.remote.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ dashboard: await dashboard() });
