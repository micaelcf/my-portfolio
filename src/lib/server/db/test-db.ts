import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import * as schema from '#lib/server/db/schema.ts';

// Test-only: never import `$app/*` here, specs of every slice use this module.

export type TestDb = {
	db: PostgresJsDatabase<typeof schema> & { $client: postgres.Sql };
	/** Disconnects and drops the database. */
	close(): Promise<void>;
};

const migrationsFolder = fileURLToPath(new URL('../../../../drizzle', import.meta.url));

function adminUrl(): string {
	if (!process.env.TEST_DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
	const url = process.env.TEST_DATABASE_URL;
	if (!url) throw new Error('TEST_DATABASE_URL is not set');
	return url;
}

async function onAdmin<T>(url: string, run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
	const sql = postgres(url, { max: 1, onnotice: () => {} });
	try {
		return await run(sql);
	} finally {
		await sql.end();
	}
}

/**
 * Creates a uniquely named database on the local test Postgres, applies the `drizzle/`
 * migrations and returns a Drizzle client on it. `close()` disconnects and drops the database.
 */
export async function createTestDb(): Promise<TestDb> {
	const admin = adminUrl();
	const name = `test_${Date.now()}_${randomBytes(4).toString('hex')}`;
	await onAdmin(admin, (sql) => sql.unsafe(`create database "${name}"`));

	const url = new URL(admin);
	url.pathname = `/${name}`;
	const client = postgres(url.href, { max: 2, onnotice: () => {} });
	const db = drizzle(client, { schema });

	const close = async () => {
		await client.end();
		await onAdmin(admin, (sql) => sql.unsafe(`drop database if exists "${name}" with (force)`));
	};

	try {
		await migrate(db, { migrationsFolder });
	} catch (error) {
		await close();
		throw error;
	}

	return { db, close };
}
