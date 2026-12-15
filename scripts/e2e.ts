/**
 * Serialized Playwright runs: `vpx scripts/e2e.ts <playwright test args…>`.
 *
 * Every e2e run owns port 4173, the build output and the `portfolio_e2e` reseed, so concurrent
 * runs (parallel builders, a gate during development) would clobber each other. This holds the
 * run lock (`src/e2e/run-lock.ts`, shared with `scripts/lighthouse.mjs`) while it runs
 * `bunx playwright test …args`. `E2E_DEV=1` serves `vp dev` instead of build + preview (faster
 * loops; proofs of record run on the build).
 */
import { spawnSync } from 'node:child_process';
import { acquireRunLock, RUN_LOCK_PORT } from '../src/e2e/run-lock.ts';

await acquireRunLock({
	onWait: () =>
		console.log(
			`[e2e] waiting for the run lock (127.0.0.1:${RUN_LOCK_PORT}, another run in progress)…`
		)
});

const result = spawnSync('bunx', ['playwright', 'test', ...process.argv.slice(2)], {
	// No shell: Windows would re-join the args unquoted and split `-g "copy email"`.
	stdio: 'inherit'
});
// Exiting releases the lock.
process.exit(result.status ?? 1);
