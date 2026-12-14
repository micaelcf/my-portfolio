// C115 (RF-009): Lighthouse mobile performance gate over the production build.
// Usage: vp run build && vpx scripts/lighthouse.mjs
//
// Seeds `portfolio_e2e`, serves the build with `vp preview` on :4174 against that database, audits
// `/` and the seeded case study with the default (mobile, simulated throttling) Lighthouse config
// in the installed Edge (`CHROME_PATH` overrides, e.g. Chrome in CI), prints one table per URL
// and exits non-zero on any budget miss.
// It holds the e2e lock while it runs: the reseed would otherwise clobber a concurrent e2e run.
import { spawn, spawnSync } from 'node:child_process';
import {
	closeSync,
	existsSync,
	mkdirSync,
	openSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const PORT = 4174;
const ORIGIN = `http://localhost:${PORT}`;
// `fixtureDoc('project').slug`, published by scripts/seed.ts (--target e2e).
const PATHS = ['/', '/projects/edge-dns-console'];
const LOCK = '.data/e2e.lock';

/** @typedef {{ id: string, label: string, budget: string, read: (lhr: import('lighthouse').Result) => number | null, pass: (value: number) => boolean, format: (value: number) => string }} Metric */

/** @param {string} id @param {import('lighthouse').Result} lhr */
const numeric = (id, lhr) => lhr.audits[id]?.numericValue ?? null;

/** @type {Metric[]} */
const METRICS = [
	{
		id: 'performance',
		label: 'Performance',
		budget: '≥ 90',
		read: (lhr) => {
			const score = lhr.categories.performance?.score;
			return typeof score === 'number' ? Math.round(score * 100) : null;
		},
		pass: (value) => value >= 90,
		format: (value) => String(value)
	},
	{
		id: 'largest-contentful-paint',
		label: 'LCP',
		budget: '< 2500 ms',
		read: (lhr) => numeric('largest-contentful-paint', lhr),
		pass: (value) => value < 2500,
		format: (value) => `${Math.round(value)} ms`
	},
	{
		id: 'cumulative-layout-shift',
		label: 'CLS',
		budget: '< 0.05',
		read: (lhr) => numeric('cumulative-layout-shift', lhr),
		pass: (value) => value < 0.05,
		format: (value) => value.toFixed(3)
	},
	{
		id: 'total-blocking-time',
		label: 'TBT',
		budget: '< 200 ms',
		read: (lhr) => numeric('total-blocking-time', lhr),
		pass: (value) => value < 200,
		format: (value) => `${Math.round(value)} ms`
	}
];

/** @param {string} message @returns {never} */
function fail(message) {
	console.error(`✘ ${message}`);
	process.exit(1);
}

/**
 * Server env as playwright.config.ts builds it. When `.env` exists (a developer machine) its
 * values win: the shell's ambient DATABASE_URL may point at another project's database. Without
 * `.env` (CI), the process env is the configuration. Either way the database is `portfolio_e2e`
 * on that server.
 * @returns {Record<string, string>}
 */
function serverEnv() {
	/** @type {Record<string, string>} */
	const base = {};
	for (const [key, value] of Object.entries(process.env)) {
		if (value !== undefined) base[key] = value;
	}
	/** @type {Record<string, string>} */
	const fileEnv = {};
	const hasEnvFile = existsSync('.env');
	if (hasEnvFile) {
		for (const [key, value] of Object.entries(parseEnv(readFileSync('.env', 'utf8')))) {
			if (value !== undefined) fileEnv[key] = value;
		}
	}
	const configured = hasEnvFile ? fileEnv.DATABASE_URL : base.DATABASE_URL;
	const database = new URL(
		configured ?? 'postgres://portfolio:portfolio@127.0.0.1:54329/portfolio'
	);
	database.pathname = '/portfolio_e2e';
	return {
		...base,
		...fileEnv,
		DATABASE_URL: database.toString(),
		DIRECT_DATABASE_URL: database.toString(),
		ORIGIN
	};
}

/** Edge's executable: `CHROME_PATH` wins, otherwise the platform's standard install locations. */
function edgePath() {
	const candidates = [
		process.env.CHROME_PATH,
		...(process.platform === 'win32'
			? [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
					.filter((dir) => dir !== undefined)
					.map((dir) => join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
			: process.platform === 'darwin'
				? ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
				: [
						'/usr/bin/microsoft-edge',
						'/usr/bin/microsoft-edge-stable',
						'/opt/microsoft/msedge/msedge'
					])
	];
	const found = candidates.find((path) => path !== undefined && path !== '' && existsSync(path));
	if (!found) fail('Microsoft Edge not found; set CHROME_PATH to its executable');
	return found;
}

/** @param {number} pid */
function ownerAlive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return /** @type {NodeJS.ErrnoException} */ (error).code === 'EPERM';
	}
}

/** Same protocol as scripts/e2e.ts: exclusive create, stale owner reclaimed. */
async function acquireLock() {
	mkdirSync('.data', { recursive: true });
	let announced = false;
	for (;;) {
		try {
			const fd = openSync(LOCK, 'wx');
			writeFileSync(fd, String(process.pid));
			closeSync(fd);
			return;
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'EEXIST') throw error;
			const pid = Number(readFileSync(LOCK, 'utf8'));
			if (!(Number.isInteger(pid) && pid > 0 && ownerAlive(pid))) {
				rmSync(LOCK, { force: true });
				continue;
			}
		}
		if (!announced) console.log(`[lighthouse] waiting for ${LOCK} (an e2e run is in progress)…`);
		announced = true;
		await new Promise((resolve) => setTimeout(resolve, 2_000));
	}
}

/** @param {import('node:child_process').ChildProcess} child */
function killTree(child) {
	if (child.pid === undefined || child.exitCode !== null) return;
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
	} else {
		child.kill('SIGTERM');
	}
}

/** Polls until the preview answers `/` with 200, or fails if it exits or takes over 60 s. */
async function waitForServer(/** @type {import('node:child_process').ChildProcess} */ child) {
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		if (child.exitCode !== null) throw new Error(`vp preview exited with code ${child.exitCode}`);
		try {
			const response = await fetch(`${ORIGIN}/`);
			if (response.ok) return;
		} catch {
			// not listening yet
		}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	throw new Error(`vp preview did not answer ${ORIGIN}/ with 200 within 60 s`);
}

/**
 * The first DOM node snippet in an audit's details (the LCP element, for routing a miss).
 * @param {unknown} value @returns {string | null}
 */
function findNode(value) {
	if (typeof value !== 'object' || value === null) return null;
	if ('type' in value && value.type === 'node' && 'snippet' in value) {
		return typeof value.snippet === 'string' ? value.snippet : null;
	}
	for (const child of Object.values(value)) {
		const found = findNode(child);
		if (found) return found;
	}
	return null;
}

/** @param {string} url @param {{ label: string, budget: string, value: string, ok: boolean }[]} rows */
function printTable(url, rows) {
	const cells = [
		['Metric', 'Value', 'Budget', 'Result'],
		...rows.map((row) => [row.label, row.value, row.budget, row.ok ? 'pass' : 'FAIL'])
	];
	const widths = cells[0].map((_, column) => Math.max(...cells.map((line) => line[column].length)));
	const format = /** @param {string[]} line */ (line) =>
		`| ${line.map((cell, column) => cell.padEnd(widths[column])).join(' | ')} |`;
	console.log(`\n${url}`);
	console.log(format(cells[0]));
	console.log(`|${widths.map((width) => '-'.repeat(width + 2)).join('|')}|`);
	for (const line of cells.slice(1)) console.log(format(line));
}

const chromePath = edgePath();
if (!existsSync('.svelte-kit/output')) fail('no production build; run `vp run build` first');

await acquireLock();
/** @type {import('node:child_process').ChildProcess | undefined} */
let preview;
/** @type {import('chrome-launcher').LaunchedChrome | undefined} */
let chrome;
let misses = 0;
/** @type {string | null} */
let error = null;
try {
	const env = serverEnv();
	const seed = spawnSync('vpx', ['scripts/seed.ts', '--target', 'e2e'], { stdio: 'inherit', env });
	if (seed.status !== 0) throw new Error(`seed exited with code ${seed.status ?? 'null'}`);

	preview = spawn('vp', ['preview', '--port', String(PORT), '--strictPort'], {
		env,
		stdio: ['ignore', 'ignore', 'inherit']
	});
	await waitForServer(preview);

	chrome = await launch({
		chromePath,
		chromeFlags: [
			'--headless=new',
			'--no-first-run',
			'--no-default-browser-check',
			'--disable-extensions'
		]
	});

	for (const path of PATHS) {
		const url = `${ORIGIN}${path}`;
		// Warm the server-side cache once, as ISR would serve it in production.
		const warm = await fetch(url);
		if (!warm.ok) throw new Error(`${url} answered ${warm.status}`);

		const result = await lighthouse(url, {
			port: chrome.port,
			output: 'json',
			logLevel: 'error',
			onlyCategories: ['performance']
		});
		if (!result) throw new Error(`Lighthouse returned no result for ${url}`);
		const { lhr } = result;
		if (lhr.runtimeError) {
			throw new Error(`${url}: ${lhr.runtimeError.code} ${lhr.runtimeError.message}`);
		}

		const rows = METRICS.map((metric) => {
			const value = metric.read(lhr);
			const ok = value !== null && metric.pass(value);
			if (!ok) misses++;
			return {
				label: metric.label,
				budget: metric.budget,
				value: value === null ? 'n/a' : metric.format(value),
				ok
			};
		});
		printTable(url, rows);
		const { formFactor, throttlingMethod } = lhr.configSettings;
		console.log(
			`  ${formFactor}, ${throttlingMethod} throttling, Lighthouse ${lhr.lighthouseVersion}`
		);
		const lcpNode = findNode(lhr.audits['lcp-breakdown-insight']?.details);
		if (lcpNode) console.log(`  LCP element: ${lcpNode}`);
	}
} catch (caught) {
	error = caught instanceof Error ? caught.message : String(caught);
} finally {
	chrome?.kill();
	if (preview) killTree(preview);
	rmSync(LOCK, { force: true });
}

if (error !== null) fail(error);
if (misses > 0) fail(`${misses} budget miss(es)`);
console.log('\n✔ every Lighthouse budget holds');
// Lighthouse can leave idle sockets behind; the preview and Edge are already gone.
process.exit(0);
