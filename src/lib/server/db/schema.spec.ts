import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { sql } from 'drizzle-orm';
import { emptyDoc } from '#lib/content/docs.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { entry, mediaAsset, mediaBlob } from '#lib/server/db/schema.ts';

// Wrap the real postgres.js factory so C21 can count the clients `db/index.ts` creates.
const postgresSpy = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('postgres', async (importOriginal) => {
	const actual = await importOriginal<{ default: (...args: unknown[]) => unknown }>();
	const factory = Object.assign((...args: unknown[]) => {
		postgresSpy.calls.push(args);
		return actual.default(...args);
	}, actual.default);
	return { ...actual, default: factory };
});

/** Postgres error code of a rejected query (drizzle wraps the driver error in `cause`). */
async function pgError(promise: Promise<unknown>) {
	const error = await promise.then(
		() => null,
		(e: unknown) => e
	);
	const cause = (error as { cause?: { code?: string; constraint_name?: string } } | null)?.cause;
	return { code: cause?.code, constraint: cause?.constraint_name };
}

describe('schema', () => {
	let t: TestDb;

	beforeAll(async () => {
		t = await createTestDb();
	});
	afterAll(async () => {
		await t?.close();
	});

	it('migrations apply to an empty database', async () => {
		const rows = await t.db.execute<{ table_name: string }>(
			sql`select table_name from information_schema.tables where table_schema = 'public'`
		);
		const tables = rows.map((r) => r.table_name).sort();
		expect(tables).toEqual(
			[
				'account',
				'contact_message',
				'entry',
				'integration',
				'media_asset',
				'media_blob',
				'resume_file',
				'session',
				'user',
				'verification'
			].sort()
		);

		const indexes = await t.db.execute<{ indexname: string }>(
			sql`select indexname from pg_indexes where tablename = 'entry'`
		);
		expect(indexes.map((r) => r.indexname)).toEqual(
			expect.arrayContaining(['entry_project_slug_uq', 'entry_profile_singleton_uq'])
		);
	});

	it('project slug unique', async () => {
		const project = { kind: 'project' as const, draft: emptyDoc('project') };
		await t.db.insert(entry).values({ ...project, slug: 'same-slug' });
		expect(await pgError(t.db.insert(entry).values({ ...project, slug: 'same-slug' }))).toEqual({
			code: '23505',
			constraint: 'entry_project_slug_uq'
		});

		await t.db.insert(entry).values([
			{ ...project, slug: null },
			{ ...project, slug: null }
		]);
		const nulls = await t.db.execute<{ n: number }>(
			sql`select count(*)::int as n from entry where kind = 'project' and slug is null`
		);
		expect(nulls[0].n).toBe(2);
	});

	it('profile singleton', async () => {
		const profile = { kind: 'profile' as const, draft: emptyDoc('profile') };
		await t.db.insert(entry).values(profile);
		expect(await pgError(t.db.insert(entry).values(profile))).toEqual({
			code: '23505',
			constraint: 'entry_profile_singleton_uq'
		});
	});

	it('bytea roundtrip', async () => {
		const bytes = randomBytes(1024 * 1024);
		const [asset] = await t.db
			.insert(mediaAsset)
			.values({ kind: 'image', originalName: 'noise.bin' })
			.returning({ id: mediaAsset.id });
		await t.db.insert(mediaBlob).values({
			hash: 'roundtrip',
			assetId: asset.id,
			format: 'avif',
			size: bytes.length,
			bytes
		});

		const [row] = await t.db
			.select({ bytes: mediaBlob.bytes })
			.from(mediaBlob)
			.where(sql`${mediaBlob.hash} = 'roundtrip'`);
		expect(Buffer.isBuffer(row.bytes)).toBe(true);
		expect(row.bytes.length).toBe(bytes.length);
		expect(row.bytes.equals(bytes)).toBe(true);
	});

	it('client pool', async () => {
		const before = postgresSpy.calls.length;
		// Dynamic on purpose: the subject is what loading the module does (and loading it once).
		const first = await import('#lib/server/db/index.ts');
		// Created at module scope: the import alone opened exactly one client.
		expect(postgresSpy.calls.length).toBe(before + 1);

		const second = await import('#lib/server/db/index.ts');
		expect(second.db).toBe(first.db);
		expect(postgresSpy.calls.length).toBe(before + 1);

		const [, options] = postgresSpy.calls[before] as [string, { max?: number } | undefined];
		expect(options?.max).toBeGreaterThanOrEqual(1);
		expect(options?.max).toBeLessThanOrEqual(2);
		expect(first.db.$client.options.max).toBe(options?.max);
	});
});
