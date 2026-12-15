/**
 * Loads the real portfolio (`content/`) into a production database that has no content yet:
 * applies pending migrations (non-destructive), refuses if any entry exists, then publishes every
 * entry through the content service with its media and OG images. A failure part-way deletes
 * what the run created (see `applyContent`), so fixing the cause and rerunning is enough.
 *
 *   vpx scripts/content-import.ts --database-url <neon direct url> --yes
 *
 * The URL is never read from the environment (shells here export other projects' DATABASE_URL),
 * and it is the only setting the import needs. Publishing here does not revalidate ISR
 * (revalidation runs only on Vercel): pages the deployed site cached before the import stay stale
 * until "Revalidate everything" in `/admin`.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { applyContent } from './apply-content.ts';
import { registerKitShims } from './kit-shims.ts';

const { values } = parseArgs({
	options: {
		'database-url': { type: 'string' },
		yes: { type: 'boolean', default: false }
	}
});
const databaseUrl = values['database-url'];
if (!databaseUrl || !values.yes) {
	console.error('Usage: vpx scripts/content-import.ts --database-url <url> --yes');
	process.exit(1);
}

if (existsSync('.env')) process.loadEnvFile('.env');
process.env.DATABASE_URL = databaseUrl;

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
try {
	await migrate(drizzle(sql), {
		migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url))
	});
	const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from entry`;
	if (count > 0) {
		throw new Error(`Refusing to import: the database already has ${count} entries`);
	}
} finally {
	await sql.end();
}

registerKitShims({ og: true });
await applyContent();
const { db } = await import('#lib/server/db/index.ts');
await db.$client.end();
console.log(`Imported the portfolio into ${new URL(databaseUrl).host}`);
