import { isHttpError } from '@sveltejs/kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { resumeFile } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { ingestPdf } from '#lib/server/media/ingest.ts';
import { GET } from './+server.ts';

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

type Event = Parameters<typeof GET>[0];
const get = (lang: 'pt' | undefined) => GET({ params: { lang } } as Event);

async function status(promise: Response | Promise<Response>): Promise<number> {
	try {
		return (await promise).status;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

const pdf = (text: string) => Buffer.from(`%PDF-1.7\n${text}\n%%EOF\n`, 'latin1');

describe('/resume.pdf alias', () => {
	it('404s in both locales when no résumé was uploaded', async () => {
		expect(await status(get(undefined))).toBe(404);
		expect(await status(get('pt'))).toBe(404);
	});

	it('302s to the current PDF of each locale without caching', async () => {
		const en = await ingestPdf(pdf('english'), 'resume-en.pdf');
		const pt = await ingestPdf(pdf('portugues'), 'resume-pt.pdf');
		await t.testDb.db.insert(resumeFile).values([
			{ locale: 'en', assetId: en.assetId },
			{ locale: 'pt-BR', assetId: pt.assetId }
		]);

		const enRes = await get(undefined);
		expect(enRes.status).toBe(302);
		expect(enRes.headers.get('location')).toBe(`/media/${en.hash}.pdf`);
		expect(enRes.headers.get('cache-control')).toBe('no-store');

		const ptRes = await get('pt');
		expect(ptRes.status).toBe(302);
		expect(ptRes.headers.get('location')).toBe(`/media/${pt.hash}.pdf`);
		expect(ptRes.headers.get('cache-control')).toBe('no-store');
	});
});
