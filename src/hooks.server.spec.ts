import { isRedirect, type RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import {
	guardAdmin,
	handleAuth,
	handleLocaleAliases,
	handleSecurityHeaders
} from './hooks.server.ts';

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

describe('locale alias redirects', () => {
	it.each([
		['/en', '/'],
		['/en/', '/'],
		['/EN/projects', '/projects'],
		['/en/projects/a?ref=x', '/projects/a?ref=x'],
		['/pt-BR', '/pt'],
		['/pt-br/', '/pt'],
		['/pt-br/resume', '/pt/resume'],
		['/PT-BR/projects/a.md', '/pt/projects/a.md'],
		// Never a protocol-relative `Location` (open redirect).
		['/en//evil.com', '/evil.com'],
		['/en/\\evil.com', '/evil.com'],
		['/en///evil.com?x=1', '/evil.com?x=1'],
		['/pt-br//evil.com', '/pt/evil.com']
	])('308s %s to %s', async (from, to) => {
		const response = await handleLocaleAliases({ event: event(from), resolve });
		expect(response.status).toBe(308);
		expect(response.headers.get('location')).toBe(to);
		expect(resolve).not.toHaveBeenCalled();
	});

	it.each(['/', '/pt', '/pt/projects', '/english', '/entries/en', '/projects/en', '/pt-br-x'])(
		'leaves %s alone',
		async (path) => {
			await handleLocaleAliases({ event: event(path), resolve });
			expect(resolve).toHaveBeenCalledTimes(1);
		}
	);
});

describe('security headers', () => {
	const answer = (contentType: string, headers: Record<string, string> = {}) =>
		vi.fn<() => Promise<Response>>(() =>
			Promise.resolve(new Response('x', { headers: { 'content-type': contentType, ...headers } }))
		);

	it('hardens documents: nosniff, referrer policy, no framing, no camera/mic/geolocation', async () => {
		const response = await handleSecurityHeaders({
			event: event('/projects/a'),
			resolve: answer('text/html; charset=utf-8')
		});
		expect(Object.fromEntries(response.headers)).toMatchObject({
			'x-content-type-options': 'nosniff',
			'referrer-policy': 'strict-origin-when-cross-origin',
			'x-frame-options': 'DENY',
			'permissions-policy': 'camera=(), microphone=(), geolocation=()'
		});
		expect(response.headers.has('content-security-policy')).toBe(false);
	});

	it('keeps framing and feature policy to documents', async () => {
		const response = await handleSecurityHeaders({
			event: event('/projects/a.md'),
			resolve: answer('text/markdown; charset=utf-8', { link: '<https://x>; rel="canonical"' })
		});
		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
		expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		expect(response.headers.has('x-frame-options')).toBe(false);
		expect(response.headers.has('permissions-policy')).toBe(false);
		expect(response.headers.get('link')).toBe('<https://x>; rel="canonical"');
	});
});
