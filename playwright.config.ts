import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from '@playwright/test';

const port = 4173;

/**
 * The e2e server env is built from `.env` plus explicit overrides, never from ambient shell
 * variables (a stale DATABASE_URL in the parent shell must not point e2e at the wrong database).
 * The database lives on the test server (`TEST_DATABASE_URL`), not on DATABASE_URL's: `.env` may
 * hold the production URL while deploying, and e2e resets its database.
 */
const fileEnv = fs.existsSync('.env') ? parseEnv(fs.readFileSync('.env', 'utf8')) : {};
const e2eDatabase = new URL(
	fileEnv.TEST_DATABASE_URL ??
		fileEnv.DATABASE_URL ??
		'postgres://portfolio:portfolio@127.0.0.1:54329/portfolio'
);
e2eDatabase.pathname = '/portfolio_e2e';

export const e2eEnv: Record<string, string> = {
	...(fileEnv as Record<string, string>),
	DATABASE_URL: e2eDatabase.toString(),
	DIRECT_DATABASE_URL: e2eDatabase.toString(),
	ORIGIN: `http://localhost:${port}`
};
// The runner itself (fixtures, global setup) reads the same values.
Object.assign(process.env, e2eEnv);

export default defineConfig({
	testMatch: '**/*.e2e.{ts,js}',
	// One seeded database: admin tests briefly change what public pages show.
	workers: 1,
	globalSetup: './src/e2e/global-setup.ts',
	webServer: {
		// Bind on all interfaces so the Obscura container can reach it over the WSL vSwitch.
		// E2E_DEV=1: dev server for fast iteration; proofs of record run on build + preview.
		command: process.env.E2E_DEV
			? `vp dev --port ${port} --host 0.0.0.0 --strictPort`
			: `bun run build && vp preview --port ${port} --host 0.0.0.0 --strictPort`,
		port,
		env: e2eEnv,
		// Never reuse whatever already listens on the port: it may be a stale build or a server on
		// another database. A busy port fails the run instead of writing through it.
		reuseExistingServer: false,
		timeout: 240_000
	},
	projects: [
		{
			name: 'obscura',
			grepInvert: /@chromium/,
			use: { baseURL: `http://localhost:${port}` }
		},
		{
			name: 'edge',
			grep: /@chromium/,
			use: { baseURL: `http://localhost:${port}` }
		}
	]
});
