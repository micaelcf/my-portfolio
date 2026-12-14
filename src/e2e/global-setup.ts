import { execFileSync } from 'node:child_process';

/** Reset `portfolio_e2e` and write the owner session before any e2e test (env set by playwright.config). */
export default function globalSetup() {
	execFileSync('vpx', ['scripts/seed.ts', '--target', 'e2e'], {
		stdio: 'inherit',
		env: process.env,
		shell: process.platform === 'win32'
	});
}
