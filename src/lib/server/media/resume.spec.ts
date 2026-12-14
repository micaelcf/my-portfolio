import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { emptyDoc, type EntryKind } from '#lib/content/docs.ts';
import { entry, mediaAsset, resumeFile } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { resumeStaleness } from './resume.ts';

const t = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return t.testDb.db;
	}
}));

beforeAll(async () => {
	t.testDb = await createTestDb();
}, 60_000);
afterAll(() => t.testDb?.close());

beforeEach(async () => {
	await t.testDb.db.delete(resumeFile);
	await t.testDb.db.delete(mediaAsset);
	await t.testDb.db.delete(entry);
});

const at = (iso: string) => new Date(iso);

async function published(kind: EntryKind, publishedAt: Date | null) {
	const doc = emptyDoc(kind);
	await t.testDb.db.insert(entry).values({
		kind,
		draft: doc,
		published: publishedAt ? doc : null,
		publishedAt
	});
}

async function uploaded(locale: 'en' | 'pt-BR', uploadedAt: Date) {
	const [{ id }] = await t.testDb.db
		.insert(mediaAsset)
		.values({ kind: 'pdf', originalName: `resume-${locale}.pdf` })
		.returning({ id: mediaAsset.id });
	await t.testDb.db.insert(resumeFile).values({ locale, assetId: id, uploadedAt });
}

describe('resumeStaleness', () => {
	it('staleness: a locale is stale iff its upload predates the latest résumé-content publish', async () => {
		await published('experience', at('2026-03-01T00:00:00Z'));
		await published('skill_group', at('2026-05-01T00:00:00Z'));
		await uploaded('en', at('2026-04-01T00:00:00Z'));
		await uploaded('pt-BR', at('2026-06-01T00:00:00Z'));

		expect(await resumeStaleness()).toEqual({ en: true, 'pt-BR': false });
	});

	it.each(['education', 'certification', 'profile'] as const)(
		'staleness: publishing %s makes an older upload stale',
		async (kind) => {
			await uploaded('en', at('2026-04-01T00:00:00Z'));
			await uploaded('pt-BR', at('2026-04-01T00:00:00Z'));
			await published(kind, at('2026-04-02T00:00:00Z'));

			expect(await resumeStaleness()).toEqual({ en: true, 'pt-BR': true });
		}
	);

	it('staleness: ignores projects and unpublished entries', async () => {
		await published('experience', at('2026-01-01T00:00:00Z'));
		await published('project', at('2026-09-01T00:00:00Z'));
		await published('education', null);
		await uploaded('en', at('2026-02-01T00:00:00Z'));
		await uploaded('pt-BR', at('2026-02-01T00:00:00Z'));

		expect(await resumeStaleness()).toEqual({ en: false, 'pt-BR': false });
	});

	it('staleness: an upload at the same instant as the latest publish is not stale', async () => {
		await published('profile', at('2026-04-01T00:00:00Z'));
		await uploaded('en', at('2026-04-01T00:00:00Z'));
		await uploaded('pt-BR', at('2026-03-31T23:59:59Z'));

		expect(await resumeStaleness()).toEqual({ en: false, 'pt-BR': true });
	});
});
