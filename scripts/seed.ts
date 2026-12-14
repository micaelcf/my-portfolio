/**
 * Resets a database, applies the migrations and seeds publishable content through the content
 * service (so every entry passes the publish gate).
 *
 *   vpx scripts/seed.ts --target dev   # DATABASE_URL
 *   vpx scripts/seed.ts --target e2e   # `portfolio_e2e` on the DATABASE_URL server, created if
 *                                      # missing, plus the owner session in .data/e2e-session.json
 *
 * Loads `.env` itself; variables already set in the environment win. Refuses non-local hosts.
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { getCookies } from 'better-auth/cookies';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import type { DocByKind, EntryKind, Localized } from '#lib/content/docs.ts';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import type * as schema from '#lib/server/db/schema.ts';
import { variables } from '../src/env.ts';

const E2E_DATABASE = 'portfolio_e2e';
const SESSION_FILE = '.data/e2e-session.json';
const SESSION_DAYS = 30;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

const { values } = parseArgs({ options: { target: { type: 'string' } } });
const target = values.target;
if (target !== 'dev' && target !== 'e2e') {
	console.error('Usage: vpx scripts/seed.ts --target e2e|dev');
	process.exit(1);
}

if (existsSync('.env')) process.loadEnvFile('.env');
const env = (name: string) => {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set`);
	return value;
};

const serverUrl = new URL(env('DATABASE_URL'));
if (!LOCAL_HOSTS.includes(serverUrl.hostname)) {
	throw new Error(`Refusing to reset a non-local database (${serverUrl.hostname})`);
}
const targetUrl = new URL(serverUrl);
if (target === 'e2e') targetUrl.pathname = `/${E2E_DATABASE}`;
// Shells on this machine export other projects' DATABASE_URL (a local 5432 passes the host check):
// only ever reset this project's databases (e2e connects to the server's maintenance db only to
// create `portfolio_e2e`, which is the one it resets).
if (!/^\/portfolio(_[a-z0-9]+)?$/.test(targetUrl.pathname)) {
	throw new Error(`Refusing to reset "${targetUrl.pathname.slice(1)}": not a portfolio database`);
}

async function withSql<T>(url: URL, run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
	const sql = postgres(url.href, { max: 1, onnotice: () => {} });
	try {
		return await run(sql);
	} finally {
		await sql.end();
	}
}

async function ensureE2eDatabase() {
	const maintenance = new URL(serverUrl);
	maintenance.pathname = '/postgres';
	await withSql(maintenance, async (sql) => {
		const [found] = await sql`select 1 from pg_database where datname = ${E2E_DATABASE}`;
		if (!found) await sql.unsafe(`create database "${E2E_DATABASE}"`);
	});
}

async function resetAndMigrate() {
	await withSql(targetUrl, async (sql) => {
		await sql.unsafe(
			'drop schema if exists drizzle cascade; drop schema if exists public cascade; create schema public;'
		);
		await migrate(drizzle(sql), { migrationsFolder });
	});
}

/**
 * The app modules import SvelteKit virtual modules. Outside Vite, serve `$app/env/private` from
 * `process.env`, and skip OG generation (it reads fonts through Vite `?url` imports and `read()`):
 * publishing from the backoffice regenerates OG images.
 */
function shimKitModules() {
	const envModule = Object.keys(variables)
		.map((name) => `export const ${name} = process.env.${name};`)
		.join('\n');
	const shims: Record<string, string> = {
		'$app/env/private': envModule,
		'#lib/server/og/generate.ts': 'export async function generateOg() { return null; }'
	};
	registerHooks({
		resolve(specifier, context, nextResolve) {
			const source = shims[specifier];
			if (source === undefined) return nextResolve(specifier, context);
			return {
				url: `data:text/javascript,${encodeURIComponent(source)}`,
				shortCircuit: true
			};
		}
	});
}

const l = (en: string, pt: string): Localized<string> => ({ en, 'pt-BR': pt });

async function seedContent() {
	// Dynamic: these modules must load after the shims and with DATABASE_URL pointing at the target.
	const service = await import('#lib/server/content/service.ts');
	const { db } = await import('#lib/server/db/index.ts');

	async function add<K extends EntryKind>(kind: K, doc: DocByKind[K], publish = true) {
		const id = await service.createEntry(kind);
		await service.saveDraft(id, kind, doc);
		if (publish) {
			const result = await service.publish(id);
			if (!result.ok) throw new Error(`Seed ${kind} refused: ${JSON.stringify(result)}`);
		}
		return id;
	}

	const profile = { ...fixtureDoc('profile'), avatar: null };
	await add('profile', profile);

	const base = fixtureDoc('experience');
	const current = await add('experience', { ...base, companyLogo: null });
	const northwind = await add('experience', {
		...base,
		company: 'Northwind Payments',
		companyLogo: null,
		title: l('Software engineer', 'Engenheiro de software'),
		period: { start: '2020-01', end: '2023-02' },
		workMode: 'hybrid',
		summary: l(
			'Built risk tooling for card payments.',
			'Criou ferramentas de risco para pagamentos com cartão.'
		),
		highlights: [l('Cut false declines by 30%.', 'Reduziu recusas indevidas em 30%.')],
		stack: ['TypeScript', 'Node.js', 'Kafka']
	});
	await add('experience', {
		...base,
		company: 'Globex',
		companyLogo: null,
		title: l('Junior developer', 'Desenvolvedor júnior'),
		period: { start: '2017-06', end: '2019-12' },
		workMode: 'onsite',
		summary: l('Maintained the customer portal.', 'Manteve o portal do cliente.'),
		highlights: [],
		stack: ['JavaScript', 'PHP']
	});

	const project = fixtureDoc('project');
	const publicProject = await add('project', {
		...project,
		experienceId: current,
		cover: null,
		gallery: [],
		body: {
			en: `${project.body.en}\n\n\`\`\`ts\nconst ttl: number = 300;\n\`\`\``,
			'pt-BR': `${project.body['pt-BR']}\n\n\`\`\`ts\nconst ttl: number = 300;\n\`\`\``
		}
	});
	const confidentialProject = await add('project', {
		...project,
		slug: 'payments-risk-engine',
		title: l('Payments risk engine', 'Motor de risco de pagamentos'),
		pitch: l(
			'Real-time scoring for card transactions.',
			'Pontuação em tempo real para transações com cartão.'
		),
		role: l('Back-end engineer', 'Engenheiro back-end'),
		period: { start: '2021-02', end: '2022-11' },
		stack: ['TypeScript', 'Kafka', 'PostgreSQL'],
		metrics: [{ label: l('Fewer false declines', 'Menos recusas indevidas'), value: '30%' }],
		visibility: 'confidential',
		links: { live: null, repo: null },
		anonymizedCompany: l('A Brazilian payments company', 'Uma empresa brasileira de pagamentos'),
		experienceId: northwind,
		cover: null,
		gallery: [],
		body: l('## Context\n\nDetails are under NDA.', '## Contexto\n\nOs detalhes estão sob NDA.')
	});
	await add(
		'project',
		{
			...project,
			slug: 'design-system',
			title: l('Design system (draft)', 'Design system (rascunho)'),
			experienceId: null,
			cover: null,
			gallery: []
		},
		false
	);
	await service.setFeatured(publicProject, true);
	await service.setFeatured(confidentialProject, true);

	await add('skill_group', fixtureDoc('skill_group'));
	await add('skill_group', {
		name: l('Back-end', 'Back-end'),
		skills: ['Node.js', 'Go', 'PostgreSQL']
	});
	await add('education', fixtureDoc('education'));
	await add('certification', fixtureDoc('certification'));

	return { db, name: profile.name };
}

/** Owner user + GitHub account + session, and the signed cookie better-auth expects. */
async function seedOwnerSession(db: PostgresJsDatabase<typeof schema>, name: string) {
	const { user, account, session } = await import('#lib/server/db/schema.ts');
	const secret = env('BETTER_AUTH_SECRET');
	const now = new Date();
	const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
	const userId = randomUUID();
	const token = randomBytes(32).toString('base64url');

	await db.insert(user).values({
		id: userId,
		name,
		email: 'owner@e2e.invalid',
		emailVerified: true,
		createdAt: now,
		updatedAt: now
	});
	await db.insert(account).values({
		id: randomUUID(),
		accountId: env('OWNER_GITHUB_ID'),
		providerId: 'github',
		userId,
		createdAt: now,
		updatedAt: now
	});
	await db.insert(session).values({
		id: randomUUID(),
		token,
		userId,
		expiresAt,
		userAgent: 'seed',
		createdAt: now,
		updatedAt: now
	});

	// better-call `signCookieValue`: `${value}.${base64 HMAC-SHA256(secret, value)}`, URI-encoded.
	const signature = createHmac('sha256', secret).update(token).digest('base64');
	const { sessionToken } = getCookies({ baseURL: env('ORIGIN'), secret });
	mkdirSync('.data', { recursive: true });
	writeFileSync(
		SESSION_FILE,
		`${JSON.stringify(
			{
				name: sessionToken.name,
				value: encodeURIComponent(`${token}.${signature}`),
				path: '/',
				httpOnly: true,
				secure: sessionToken.attributes.secure ?? false,
				sameSite: 'Lax',
				expires: Math.floor(expiresAt.getTime() / 1000)
			},
			null,
			'\t'
		)}\n`
	);
}

if (target === 'e2e') await ensureE2eDatabase();
await resetAndMigrate();

process.env.DATABASE_URL = targetUrl.href;
shimKitModules();
const { db, name } = await seedContent();
try {
	if (target === 'e2e') await seedOwnerSession(db, name);
} finally {
	await db.$client.end();
}
console.log(`Seeded ${target} database ${targetUrl.pathname.slice(1)}`);
