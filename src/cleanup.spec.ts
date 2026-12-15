import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vite-plus/test';
import * as schema from '#lib/server/db/schema.ts';

const SRC = 'src';
const SOURCE_FILE = /\.(?:[cm]?[jt]s|svelte)$/;
const DEMO_IMPORT = /(?:\bfrom|\bimport\s*\(?)\s*['"][^'"]*\bdemo\//;

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((f) => SOURCE_FILE.test(f))
		.map((f) => join(dir, f));
}

describe('scaffold residue', () => {
	it('has no demo routes or vitest examples', () => {
		expect(existsSync(join(SRC, 'routes', 'demo'))).toBe(false);
		expect(existsSync(join(SRC, 'lib', 'vitest-examples'))).toBe(false);
	});

	it('has no task table in the schema', () => {
		const tables = Object.values(schema)
			.filter((value) => is(value, PgTable))
			.map((table) => getTableConfig(table).name);
		expect(tables).toContain('user');
		expect(tables).not.toContain('task');
		expect(Object.keys(schema)).not.toContain('task');
	});

	it('has no file under src/ importing from demo/', () => {
		const files = sourceFiles(SRC);
		expect(files.length).toBeGreaterThan(0);
		const offenders = files.filter((f) => DEMO_IMPORT.test(readFileSync(f, 'utf8')));
		expect(offenders).toEqual([]);
	});
});
