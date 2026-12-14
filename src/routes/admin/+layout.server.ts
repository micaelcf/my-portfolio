import type { LayoutServerLoad } from './$types';

/** The hooks redirect anonymous `/admin/**` requests to the login page, which shares this layout. */
export const load: LayoutServerLoad = ({ locals }) => ({
	owner: locals.user ? { name: locals.user.name } : null
});
