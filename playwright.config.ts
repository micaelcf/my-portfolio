import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

// Load .env (Obscura CDP token, DB URLs) for the test runner and the preview server it spawns.
if (fs.existsSync('.env')) process.loadEnvFile('.env');

const port = 4173;

export default defineConfig({
	testMatch: '**/*.e2e.{ts,js}',
	webServer: {
		// Bind on all interfaces so the Obscura container reaches it via host.containers.internal.
		command: `bun run build && vp preview --port ${port} --host 0.0.0.0`,
		port,
		reuseExistingServer: !process.env.CI,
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
