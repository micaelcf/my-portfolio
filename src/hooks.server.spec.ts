import { isRedirect, type RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { guardAdmin, handleAuth } from './hooks.server.ts';

const { getSession } = vi.hoisted(() => ({
	getSession: vi.fn<() => Promise<null>>(() => Promise.resolve(null))
}));

vi.mock('#lib/server/auth.ts', () => ({ auth: { api: { getSession } } }));
vi.mock('better-auth/svelte-kit', () => ({
	svelteKitHandler: ({
		event,
		resolve
	}: {
		event: RequestEvent;
		resolve: (e: RequestEvent) => unknown;
	}) => resolve(event)
}));
vi.mock('$app/env', () => ({ building: false }));
vi.mock('wuchale/load-utils/server', () => ({
	loadLocales: vi.fn<() => Promise<void>>(),
	runWithLocale: (_locale: string, fn: () => unknown) => fn()
}));
vi.mock('./locales/main.loader.server.svelte.js', () => ({
	key: 'main',
	loadCount: 1,
	loadCatalog: vi.fn<() => Promise<void>>()
}));

function event(path: string, { remote = false, user }: { remote?: boolean; user?: object } = {}) {
	return {
		url: new URL(`http://localhost${path}`),
		isRemoteRequest: remote,
		request: new Request(`http://localhost${path}`),
		locals: user ? { user } : {}
	} as unknown as RequestEvent;
}

const resolve = vi.fn<() => Promise<Response>>(() => Promise.resolve(new Response('ok')));

beforeEach(() => {
	getSession.mockClear();
	resolve.mockClear();
});

describe('session scope', () => {
	it.each(['/admin', '/api/auth/callback/github', '/api/admin/media'])(
		'reads the session for %s',
		async (path) => {
			await handleAuth({ event: event(path), resolve });
			expect(getSession).toHaveBeenCalledTimes(1);
		}
	);

	it('reads the session for remote requests', async () => {
		await handleAuth({ event: event('/_app/remote/abc', { remote: true }), resolve });
		expect(getSession).toHaveBeenCalledTimes(1);
	});

	it.each(['/', '/pt', '/projects/a', '/media/h.webp'])(
		'never reads the session for %s',
		async (path) => {
			await handleAuth({ event: event(path), resolve });
			expect(getSession).not.toHaveBeenCalled();
			expect(resolve).toHaveBeenCalledTimes(1);
		}
	);
});

describe('admin redirect', () => {
	it('redirects anonymous /admin/projects to /admin/login with 303', async () => {
		let thrown: unknown;
		try {
			await guardAdmin({ event: event('/admin/projects'), resolve });
		} catch (error) {
			thrown = error;
		}
		expect(isRedirect(thrown)).toBe(true);
		expect(thrown).toMatchObject({ status: 303, location: '/admin/login' });
		expect(resolve).not.toHaveBeenCalled();
	});

	it('lets anonymous /admin/login through', async () => {
		await guardAdmin({ event: event('/admin/login'), resolve });
		expect(resolve).toHaveBeenCalledTimes(1);
	});

	it('lets the owner into /admin/projects', async () => {
		await guardAdmin({ event: event('/admin/projects', { user: { id: 'u1' } }), resolve });
		expect(resolve).toHaveBeenCalledTimes(1);
	});
});

describe('api admin 401', () => {
	it('answers anonymous POST /api/admin/media with 401', async () => {
		const response = await guardAdmin({ event: event('/api/admin/media'), resolve });
		expect(response.status).toBe(401);
		expect(resolve).not.toHaveBeenCalled();
	});
});
