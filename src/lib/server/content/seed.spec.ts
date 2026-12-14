import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type { auth as authInstance } from '#lib/server/auth.ts';
import * as schema from '#lib/server/db/schema.ts';

// The seed signs the cookie with the env it loads (process.env, then `.env`), and so does this
// spec, so the session file it leaves behind stays valid for the e2e server.
vi.mock('$app/env/private', () => ({
	ORIGIN: process.env.ORIGIN,
	BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
	OWNER_GITHUB_ID: process.env.OWNER_GITHUB_ID
}));
vi.mock('$app/server', () => ({ getRequestEvent: () => undefined }));

type SessionCookie = { name: string; value: string };

describe('seed --target e2e', () => {
	const state = {} as {
		auth: typeof authInstance;
		client: postgres.Sql;
		db: PostgresJsDatabase<typeof schema>;
		cookie: SessionCookie;
	};

	beforeAll(async () => {
		if (existsSync('.env')) process.loadEnvFile('.env');
		const server = process.env.TEST_DATABASE_URL;
		if (!server) throw new Error('TEST_DATABASE_URL is not set');

		// Seed on the test Postgres server (the seed derives `portfolio_e2e` from DATABASE_URL).
		const vpx = process.platform === 'win32' ? 'vpx.exe' : 'vpx';
		execFileSync(vpx, ['scripts/seed.ts', '--target', 'e2e'], {
			env: { ...process.env, DATABASE_URL: server },
			stdio: 'pipe'
		});
		state.cookie = JSON.parse(readFileSync('.data/e2e-session.json', 'utf8')) as SessionCookie;

		const url = new URL(server);
		url.pathname = '/portfolio_e2e';
		state.client = postgres(url.href, { max: 2, onnotice: () => {} });
		state.db = drizzle(state.client, { schema });
		vi.resetModules();
		vi.doMock('#lib/server/db/index.ts', () => ({ db: state.db }));
		state.auth = (await import('#lib/server/auth.ts')).auth;
	}, 120_000);

	afterAll(async () => {
		vi.doUnmock('#lib/server/db/index.ts');
		await state.client?.end();
	});

	it('writes a session cookie better-auth accepts for the GitHub owner', async () => {
		const { name, value } = state.cookie;
		const result = await state.auth.api.getSession({
			headers: new Headers({ cookie: `${name}=${value}` })
		});

		expect(result?.user.id).toBeDefined();
		const [owner] = await state.db
			.select()
			.from(schema.account)
			.where(eq(schema.account.userId, result?.user.id ?? ''));
		expect(owner).toMatchObject({ providerId: 'github', accountId: process.env.OWNER_GITHUB_ID });
	});

	it('the cookie signature is checked', async () => {
		const { name, value } = state.cookie;
		const tampered = `${value.slice(0, -4)}AAAA`;
		const result = await state.auth.api.getSession({
			headers: new Headers({ cookie: `${name}=${tampered}` })
		});
		expect(result).toBeNull();
	});

	it('seeds the published content through the gate', async () => {
		const published = await state.db
			.select({ kind: schema.entry.kind, doc: schema.entry.published })
			.from(schema.entry)
			.where(isNotNull(schema.entry.published));
		const count = (kind: string) => published.filter((r) => r.kind === kind).length;
		expect(count('profile')).toBe(1);
		expect(count('experience')).toBe(3);
		expect(count('project')).toBe(2);
		expect(count('skill_group')).toBeGreaterThan(0);
		expect(count('education')).toBe(1);
		expect(count('certification')).toBe(1);

		const visibilities = published.flatMap((r) =>
			r.doc && 'visibility' in r.doc ? [r.doc.visibility] : []
		);
		expect(visibilities.sort()).toEqual(['confidential', 'public']);

		const draftOnly = await state.db
			.select({ id: schema.entry.id })
			.from(schema.entry)
			.where(and(eq(schema.entry.kind, 'project'), isNull(schema.entry.published)));
		expect(draftOnly).toHaveLength(1);
	});
});
