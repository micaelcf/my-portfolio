/**
 * Serialized Playwright runs: `vpx scripts/e2e.ts <playwright test args…>`.
 *
 * Every e2e run owns port 4173, the build output and the `portfolio_e2e` reseed, so concurrent
 * runs (parallel builders, a gate during development) would clobber each other. This takes an
 * exclusive lock file, runs `bunx playwright test …args`, and releases it. A lock whose owner pid
 * is gone is reclaimed. `E2E_DEV=1` serves `vp dev` instead of build + preview (faster loops;
 * proofs of record run on the build).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync, closeSync } from 'node:fs';

const LOCK = '.data/e2e.lock';
const POLL_MS = 2_000;

function ownerAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'EPERM';
	}
}

function tryAcquire(): boolean {
	try {
		const fd = openSync(LOCK, 'wx');
		writeFileSync(fd, String(process.pid));
		closeSync(fd);
		return true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
		const pid = Number(readFileSync(LOCK, 'utf8'));
		if (Number.isInteger(pid) && pid > 0 && ownerAlive(pid)) return false;
		rmSync(LOCK, { force: true });
		return false;
	}
}

mkdirSync('.data', { recursive: true });
let announced = false;
while (!tryAcquire()) {
	if (!announced) console.log(`[e2e] waiting for ${LOCK} (another run in progress)…`);
	announced = true;
	await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}

let status = 1;
try {
	const result = spawnSync('bunx', ['playwright', 'test', ...process.argv.slice(2)], {
		// No shell: Windows would re-join the args unquoted and split `-g "copy email"`.
		stdio: 'inherit'
	});
	status = result.status ?? 1;
} finally {
	rmSync(LOCK, { force: true });
}
process.exit(status);
