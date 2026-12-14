// Asserts the shape of the GitHub workflows:
//   backup.yml (C117, RF-042): weekly encrypted pg_dump uploaded as an artifact.
//   ci.yml (RF-009): static gates, postgres service, js-budget and Lighthouse on push/PR.
// Usage: node scripts/verify-workflows.mjs [--backup <file>] [--ci <file>]
// Exits non-zero listing every failing clause of every file.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseDocument } from 'yaml';

const { values: files } = parseArgs({
	options: {
		backup: { type: 'string', default: '.github/workflows/backup.yml' },
		ci: { type: 'string', default: '.github/workflows/ci.yml' }
	}
});

/**
 * @typedef {{ name?: unknown, uses?: unknown, run?: unknown, env?: unknown, with?: unknown }} Step
 * @typedef {{ step: Step, env: Record<string, unknown>, index: number }} StepEntry
 * @typedef {{ name: string, ok: boolean, detail?: string }} Clause
 * @typedef {(name: string, ok: boolean, detail?: string) => void} AddClause
 */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** @param {unknown} value @returns {Record<string, unknown>} */
const record = (value) => (isRecord(value) ? value : {});

/** @param {unknown} value @returns {string} */
const text = (value) => (typeof value === 'string' ? value : '');

/** @param {string} secret */
const secretExpr = (secret) => new RegExp(String.raw`\$\{\{\s*secrets\.${secret}\s*\}\}`);

/** A crontab field holding exactly one value (no list, range or step). */
const SINGLE = /^\d+$/;
const DAY_NAMES = /^(sun|mon|tue|wed|thu|fri|sat)$/i;

/** Fires exactly once a week: fixed minute and hour, any day of month and month, one weekday. */
function isWeeklyCron(/** @type {string} */ cron) {
	const fields = cron.trim().split(/\s+/);
	if (fields.length !== 5) return false;
	const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
	return (
		SINGLE.test(minute) &&
		Number(minute) < 60 &&
		SINGLE.test(hour) &&
		Number(hour) < 24 &&
		dayOfMonth === '*' &&
		month === '*' &&
		((SINGLE.test(dayOfWeek) && Number(dayOfWeek) <= 7) || DAY_NAMES.test(dayOfWeek))
	);
}

/**
 * Whether a step's `run` reads the secret: inline, or through an env var (step, job or workflow
 * level) bound to it and referenced in the script.
 * @param {Step} step @param {Record<string, unknown>} inherited @param {string} secret
 */
function readsSecret(step, inherited, secret) {
	const run = text(step.run);
	const expr = secretExpr(secret);
	if (expr.test(run)) return true;
	const env = { ...inherited, ...record(step.env) };
	return Object.entries(env).some(
		([name, value]) => expr.test(text(value)) && new RegExp(String.raw`\$\{?${name}\b`).test(run)
	);
}

/**
 * Whether a `run` line prints the secret (inline or through an env var bound to it) with
 * echo/printf: to the log, or to a file or pipe that outlives the step's intent.
 * @param {Step} step @param {Record<string, unknown>} inherited @param {string} secret
 */
function echoesSecret(step, inherited, secret) {
	const env = { ...inherited, ...record(step.env) };
	const references = [
		secretExpr(secret).source,
		...Object.entries(env)
			.filter(([, value]) => secretExpr(secret).test(text(value)))
			.map(([name]) => String.raw`\$\{?${name}\b`)
	];
	const leak = new RegExp(String.raw`\b(echo|printf)\b.*(${references.join('|')})`);
	return text(step.run)
		.split('\n')
		.some((line) => leak.test(line));
}

/** Every job's steps, flattened, each with the workflow + job env it inherits. */
function stepsOf(/** @type {Record<string, unknown>} */ workflow) {
	/** @type {StepEntry[]} */
	const steps = [];
	for (const job of Object.values(record(workflow.jobs)).map(record)) {
		const env = { ...record(workflow.env), ...record(job.env) };
		const list = Array.isArray(job.steps) ? job.steps : [];
		list.forEach((step, index) => steps.push({ step: record(step), env, index }));
	}
	return steps;
}

/** @param {StepEntry[]} steps @param {AddClause} clause */
function checkPinned(steps, clause) {
	const unpinned = steps
		.map(({ step }) => text(step.uses))
		.filter((uses) => uses !== '' && !/^[\w.-]+\/[\w./-]+@v\d+$/.test(uses));
	clause(
		'every action is pinned to a major version (@vN)',
		unpinned.length === 0,
		unpinned.join(', ')
	);
}

/** @param {Record<string, unknown>} workflow @param {AddClause} clause */
function verifyBackup(workflow, clause) {
	const triggers = record(workflow.on);
	const schedule = Array.isArray(triggers.schedule) ? triggers.schedule : [];
	const crons = schedule.map((entry) => text(record(entry).cron));
	clause(
		'on.schedule has a weekly cron',
		crons.some(isWeeklyCron),
		`crons: ${JSON.stringify(crons)}`
	);
	clause('on.workflow_dispatch allows manual runs', 'workflow_dispatch' in triggers);

	clause('defines at least one job', Object.keys(record(workflow.jobs)).length > 0);

	const steps = stepsOf(workflow);
	const dump = steps.find(
		({ step, env }) =>
			/\bpg_dump\b/.test(text(step.run)) && readsSecret(step, env, 'DIRECT_DATABASE_URL')
	);
	clause('a pg_dump step reads secrets.DIRECT_DATABASE_URL', dump !== undefined);

	const encrypt = steps.find(
		({ step, env }) =>
			/\bgpg\b/.test(text(step.run)) &&
			/(--symmetric|\s-c)\b/.test(text(step.run)) &&
			readsSecret(step, env, 'BACKUP_PASSPHRASE')
	);
	clause('a gpg --symmetric step encrypts with secrets.BACKUP_PASSPHRASE', encrypt !== undefined);
	clause(
		'encryption runs after the dump',
		!!dump && !!encrypt && encrypt.index > dump.index,
		dump && encrypt ? `dump step ${dump.index}, encrypt step ${encrypt.index}` : undefined
	);

	const leaks = steps.filter(({ step, env }) => echoesSecret(step, env, 'BACKUP_PASSPHRASE'));
	clause(
		'BACKUP_PASSPHRASE is never printed to the log',
		leaks.length === 0,
		leaks.map(({ step }) => text(step.name)).join(', ')
	);

	const upload = steps.find(({ step }) => text(step.uses).startsWith('actions/upload-artifact@'));
	const uploadPath = text(record(upload?.step.with).path);
	clause('an actions/upload-artifact step exists', upload !== undefined);
	clause(
		'the uploaded artifact is the encrypted dump (.gpg) and nothing unencrypted',
		uploadPath !== '' &&
			uploadPath.split('\n').every((line) => !line.trim() || /\.gpg\s*$/.test(line)),
		`path: ${JSON.stringify(uploadPath)}`
	);
	clause('upload runs after encryption', !!upload && !!encrypt && upload.index > encrypt.index);
	checkPinned(steps, clause);
}

/** The bun version package.json pins in `devEngines.packageManager`. */
function pinnedBunVersion() {
	/** @type {unknown} */
	const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
	const manager = record(record(record(manifest).devEngines).packageManager);
	return manager.name === 'bun' ? text(manager.version) : '';
}

/** @param {Record<string, unknown>} workflow @param {AddClause} clause */
function verifyCi(workflow, clause) {
	const triggers = record(workflow.on);
	const push = record(triggers.push);
	const branches = Array.isArray(push.branches) ? push.branches : [];
	clause(
		'on.push runs on master',
		branches.includes('master'),
		`branches: ${JSON.stringify(branches)}`
	);
	clause('on.pull_request runs on pull requests', 'pull_request' in triggers);

	const jobs = Object.values(record(workflow.jobs)).map(record);
	const images = jobs.flatMap((job) =>
		Object.values(record(job.services)).map((service) => text(record(service).image))
	);
	clause(
		'a postgres:17 service container backs the tests and the seed',
		images.some((image) => /^postgres:17(\b|$)/.test(image)),
		`images: ${JSON.stringify(images)}`
	);

	const steps = stepsOf(workflow);
	/** @param {RegExp} pattern */
	const runStep = (pattern) => steps.find(({ step }) => pattern.test(text(step.run)));

	const bun = steps.find(({ step }) => text(step.uses).startsWith('oven-sh/setup-bun@'));
	const wanted = pinnedBunVersion();
	const got = text(record(bun?.step.with)['bun-version']);
	clause(
		'setup-bun installs the bun version pinned in package.json devEngines',
		wanted !== '' && got === wanted,
		`workflow: ${JSON.stringify(got)}, package.json: ${JSON.stringify(wanted)}`
	);
	const install = runStep(/\bbun install\b.*--frozen-lockfile/);
	clause('dependencies install with bun install --frozen-lockfile', install !== undefined);

	const check = runStep(/^\s*(bunx\s+)?vp check\b/m);
	const svelteCheck = runStep(/^\s*(bunx\s+)?vp run check\b/m);
	clause('static gates run: vp check and vp run check', !!check && !!svelteCheck);

	const build = runStep(/\b(bun|vp) run build\b/);
	const budget = runStep(/\bscripts\/verify-build\.ts\s+js-budget\b/);
	const lighthouse = runStep(/\bscripts\/lighthouse\.mjs\b/);
	clause('a production build step runs', build !== undefined);
	clause(
		'the first-load JS budget (verify-build.ts js-budget) runs after the build',
		!!build && !!budget && budget.index > build.index
	);
	clause(
		'the Lighthouse gate (scripts/lighthouse.mjs) runs after the build',
		!!build && !!lighthouse && lighthouse.index > build.index
	);
	clause(
		'the Lighthouse step sets CHROME_PATH',
		!!lighthouse && text({ ...lighthouse.env, ...record(lighthouse.step.env) }.CHROME_PATH) !== ''
	);

	clause(
		'reads no repository secrets (every CI credential is a throwaway)',
		!/\bsecrets\./.test(JSON.stringify(workflow))
	);
	checkPinned(steps, clause);
}

/** @type {[string, (workflow: Record<string, unknown>, clause: AddClause) => void][]} */
const targets = [
	[files.backup, verifyBackup],
	[files.ci, verifyCi]
];

let failures = 0;
for (const [file, verify] of targets) {
	/** @type {Clause[]} */
	const clauses = [];
	/** @type {AddClause} */
	const clause = (name, ok, detail) => {
		clauses.push({ name, ok, detail });
	};

	/** @type {string | null} */
	let source = null;
	try {
		source = readFileSync(file, 'utf8');
	} catch (error) {
		clause(`${file} exists`, false, String(error));
	}
	if (source !== null) {
		const document = parseDocument(source, { prettyErrors: true });
		const errors = document.errors.map((error) => error.message);
		/** @type {unknown} */
		const parsed = errors.length === 0 ? document.toJS() : null;
		clause('valid YAML mapping', errors.length === 0 && isRecord(parsed), errors.join('; '));
		verify(record(parsed), clause);
	}

	console.log(`\n${file}`);
	for (const c of clauses) {
		const detail = !c.ok && c.detail ? ` (${c.detail})` : '';
		console.log(`${c.ok ? '✔' : '✘'} ${c.name}${detail}`);
	}
	const failed = clauses.filter((c) => !c.ok);
	failures += failed.length;
	if (failed.length > 0) {
		console.error(`${file}: ${failed.length} failing clause(s):`);
		for (const c of failed) console.error(`  - ${c.name}`);
	} else {
		console.log(`${file}: all ${clauses.length} clauses hold`);
	}
}
if (failures > 0) process.exit(1);
