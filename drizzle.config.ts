import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'drizzle-kit';

// This repo's .env wins over the shell: other projects' DATABASE_URL may be exported there.
const fileEnv = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
const url =
	fileEnv.DIRECT_DATABASE_URL ??
	fileEnv.DATABASE_URL ??
	process.env.DIRECT_DATABASE_URL ??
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
