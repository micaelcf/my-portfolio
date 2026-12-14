import { error, redirect } from '@sveltejs/kit';
import { auth } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

/** better-auth redirects failed callbacks here with `?error=<code>` (`onAPIError.errorURL`). */
function errorMessage(code: string | null): string | null {
	if (!code) return null;
	if (code === 'not_allowed') return 'This account is not authorized';
	return 'Sign-in failed. Please try again.';
}

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, '/admin');
	return { error: errorMessage(url.searchParams.get('error')) };
};

export const actions: Actions = {
	default: async () => {
		// sveltekitCookies forwards the OAuth state cookie set by this call.
		const { url } = await auth.api.signInSocial({
			body: { provider: 'github', callbackURL: '/admin', errorCallbackURL: '/admin/login' }
		});
		if (!url) error(500, 'GitHub sign-in is unavailable');
		// Kit 3 refuses external redirects unless the origin is allowlisted.
		redirect(303, url, { external: ['https://github.com'] });
	}
};
