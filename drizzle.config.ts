import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'drizzle-kit';

// Other projects export DATABASE_URL in this machine's shells, so an ambient DATABASE_URL never
// beats this repo's .env. An explicit DIRECT_DATABASE_URL does (production migrations:
// `DIRECT_DATABASE_URL=<neon direct url> vpx drizzle-kit migrate`).
const fileEnv = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
const url =
	process.env.DIRECT_DATABASE_URL ??
	fileEnv.DIRECT_DATABASE_URL ??
	fileEnv.DATABASE_URL ??
	process.env.DATABASE_URL;
if (!url) throw new Error('DIRECT_DATABASE_URL (or DATABASE_URL) is not set');

export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	dbCredentials: { url },
	verbose: true,
	strict: true
});
