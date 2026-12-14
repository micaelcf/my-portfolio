// C117 (RF-042): asserts the database backup workflow's shape.
// Usage: node scripts/verify-workflows.mjs [workflow file, default .github/workflows/backup.yml]
// Exits non-zero listing every failing clause.
import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';

const FILE = process.argv[2] ?? '.github/workflows/backup.yml';

/**
 * @typedef {{ name?: unknown, uses?: unknown, run?: unknown, env?: unknown, with?: unknown }} Step
 * @typedef {{ name: string, ok: boolean, detail?: string }} Clause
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

/** @type {Clause[]} */
const clauses = [];
/** @param {string} name @param {boolean} ok @param {string} [detail] */
const clause = (name, ok, detail) => clauses.push({ name, ok, detail });

/** @type {string | null} */
let source = null;
try {
	source = readFileSync(FILE, 'utf8');
} catch (error) {
	clause(`${FILE} exists`, false, String(error));
}

if (source !== null) {
	const document = parseDocument(source, { prettyErrors: true });
	const errors = document.errors.map((error) => error.message);
	/** @type {unknown} */
	const parsed = errors.length === 0 ? document.toJS() : null;
	clause('valid YAML mapping', errors.length === 0 && isRecord(parsed), errors.join('; '));

	const workflow = record(parsed);
	const triggers = record(workflow.on);
	const schedule = Array.isArray(triggers.schedule) ? triggers.schedule : [];
	const crons = schedule.map((entry) => text(record(entry).cron));
	clause(
		'on.schedule has a weekly cron',
		crons.some(isWeeklyCron),
		`crons: ${JSON.stringify(crons)}`
	);
	clause('on.workflow_dispatch allows manual runs', 'workflow_dispatch' in triggers);

	const jobs = Object.values(record(workflow.jobs)).map(record);
	clause('defines at least one job', jobs.length > 0);

	/** @type {{ step: Step, env: Record<string, unknown>, index: number }[]} */
	const steps = [];
	for (const job of jobs) {
		const env = { ...record(workflow.env), ...record(job.env) };
		const list = Array.isArray(job.steps) ? job.steps : [];
		list.forEach((step, index) => steps.push({ step: record(step), env, index }));
	}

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

	const unpinned = steps
		.map(({ step }) => text(step.uses))
		.filter((uses) => uses !== '' && !/^[\w.-]+\/[\w./-]+@v\d+$/.test(uses));
	clause(
		'every action is pinned to a major version (@vN)',
		unpinned.length === 0,
		unpinned.join(', ')
	);
}

const failed = clauses.filter((c) => !c.ok);
for (const c of clauses) {
	const detail = !c.ok && c.detail ? ` (${c.detail})` : '';
	console.log(`${c.ok ? '✔' : '✘'} ${c.name}${detail}`);
}
if (failed.length > 0) {
	console.error(`\n${FILE}: ${failed.length} failing clause(s):`);
	for (const c of failed) console.error(`  - ${c.name}`);
	process.exit(1);
}
console.log(`\n${FILE}: all ${clauses.length} clauses hold`);
