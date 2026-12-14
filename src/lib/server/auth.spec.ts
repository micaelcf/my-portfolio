import type { GenericEndpointContext } from 'better-auth';
import { runWithEndpointContext } from '@better-auth/core/context';
import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { ownerGate } from './auth/owner-gate.ts';
import type { auth as authInstance } from './auth.ts';
import { account, session, user } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';

type Auth = typeof authInstance;

const env = vi.hoisted(() => ({
	ORIGIN: 'http://localhost:5173',
	BETTER_AUTH_SECRET: 'test-secret-'.padEnd(48, 'x'),
	GITHUB_CLIENT_ID: 'gh-client-id',
	GITHUB_CLIENT_SECRET: 'gh-client-secret',
	OWNER_GITHUB_ID: '4242'
}));
vi.mock('$app/env/private', () => env);
vi.mock('$app/server', () => ({ getRequestEvent: () => undefined }));

const github = (id: unknown) =>
	({ method: 'oauth', oauth: { providerId: 'github', profile: { id } } }) as const;

/**
 * A fresh test database and an `auth` instance bound to it. `auth` binds its adapter to the
 * db at module load, so each database needs its own module instance (hence the dynamic import).
 */
function useTestAuth() {
	const state = {} as { testDb: TestDb; auth: Auth };
	beforeAll(async () => {
		state.testDb = await createTestDb();
		vi.resetModules();
		vi.doMock('#lib/server/db/index.ts', () => ({ db: state.testDb.db }));
		state.auth = (await import('./auth.ts')).auth;
	}, 60_000);
	afterAll(async () => {
		vi.doUnmock('#lib/server/db/index.ts');
		await state.testDb?.close();
	});
	return state;
}

describe('owner gate', () => {
	it('accepts the owner even though GitHub sends the id as a number', () => {
		expect(ownerGate(github(4242), '4242')).toBeUndefined();
	});

	it('rejects another GitHub id', () => {
		expect(ownerGate(github(4243), '4242')).toEqual({ error: 'not_allowed' });
	});

	it('rejects another OAuth provider with the owner id', () => {
		const google = { method: 'oauth', oauth: { providerId: 'google', profile: { id: 4242 } } };
		expect(ownerGate(google, '4242')).toEqual({ error: 'not_allowed' });
	});

	it('rejects email sign-ups', () => {
		expect(ownerGate({ method: 'email' }, '4242')).toEqual({ error: 'not_allowed' });
	});
});

describe('email signup disabled', () => {
	const t = useTestAuth();

	it('answers POST /api/auth/sign-up/email with 400 and creates no user', async () => {
		const res = await t.auth.handler(
			new Request(`${env.ORIGIN}/api/auth/sign-up/email`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: env.ORIGIN },
				body: JSON.stringify({
					email: 'intruder@example.com',
					password: 'correct-horse-battery',
					name: 'Intruder'
				})
			})
		);
		expect(res.status).toBe(400);
		const [{ n }] = await t.testDb.db.select({ n: count() }).from(user);
		expect(n).toBe(0);
	});
});

describe('no rows on reject', () => {
	const t = useTestAuth();

	/** Runs `internalAdapter.createUser` the way the OAuth callback does: inside an endpoint context. */
	async function createGithubUser(githubId: number, email: string) {
		const context = await t.auth.$context;
		return runWithEndpointContext({ context } as GenericEndpointContext, () =>
			context.internalAdapter.createUser(
				{ name: 'Someone', email, emailVerified: true },
				github(githubId)
			)
		);
	}

	async function rows() {
		const { db } = t.testDb;
		const [[u], [a], [s]] = await Promise.all([
			db.select({ n: count() }).from(user),
			db.select({ n: count() }).from(account),
			db.select({ n: count() }).from(session)
		]);
		return { user: u.n, account: a.n, session: s.n };
	}

	it('leaves user, account and session empty when the gate rejects a GitHub login', async () => {
		await expect(createGithubUser(4243, 'stranger@example.com')).rejects.toMatchObject({
			body: { code: 'not_allowed' }
		});
		expect(await rows()).toEqual({ user: 0, account: 0, session: 0 });
	});

	it('creates the owner on the same database (control)', async () => {
		const created = await createGithubUser(4242, 'owner@example.com');
		expect(created).toMatchObject({ email: 'owner@example.com' });
		expect((await rows()).user).toBe(1);
	});
});
