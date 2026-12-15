import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { actions, load } from './+page.server.ts';

const { signInSocial } = vi.hoisted(() => ({
	signInSocial: vi.fn<() => Promise<{ url?: string; redirect: boolean }>>()
}));
vi.mock('#lib/server/auth.ts', () => ({ auth: { api: { signInSocial } } }));

const GITHUB_URL = 'https://github.com/login/oauth/authorize?client_id=x&state=abc';

type LoadEvent = Parameters<typeof load>[0];
type ActionEvent = Parameters<(typeof actions)['default']>[0];

function loadEvent(path: string, user?: object) {
	return { url: new URL(`http://localhost${path}`), locals: user ? { user } : {} } as LoadEvent;
}

async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (e) {
		return e;
	}
	return undefined;
}

beforeEach(() => signInSocial.mockReset());

describe('/admin/login load', () => {
	it('shows "This account is not authorized" for ?error=not_allowed', async () => {
		const data = await load(loadEvent('/admin/login?error=not_allowed'));
		expect(data).toEqual({ error: 'This account is not authorized' });
	});

	it('shows no error without the query parameter', async () => {
		const data = await load(loadEvent('/admin/login'));
		expect(data).toEqual({ error: null });
	});

	it('sends a signed-in owner to the dashboard', async () => {
		const e = await thrown(() => load(loadEvent('/admin/login', { id: 'u1' })));
		expect(isRedirect(e) && e.status === 303 && e.location === '/admin').toBe(true);
	});
});

describe('/admin/login sign-in action', () => {
	it('redirects 303 to the URL returned by signInSocial', async () => {
		signInSocial.mockResolvedValue({ url: GITHUB_URL, redirect: true });
		const e = await thrown(() => actions.default({} as ActionEvent));
		expect(isRedirect(e)).toBe(true);
		expect(e).toMatchObject({ status: 303, location: GITHUB_URL });
		expect(signInSocial).toHaveBeenCalledWith({
			body: { provider: 'github', callbackURL: '/admin', errorCallbackURL: '/admin/login' }
		});
	});
});
