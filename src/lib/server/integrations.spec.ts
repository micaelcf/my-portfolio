import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { integration } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import {
	getOpenAI,
	getResend,
	listIntegrations,
	saveIntegration,
	testIntegration
} from './integrations.ts';

const state = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('$app/env/private', () => ({
	BETTER_AUTH_SECRET: 'b'.repeat(48),
	INTEGRATIONS_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64')
}));
vi.mock('$app/env', () => ({ dev: false }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return state.testDb.db;
	}
}));

beforeAll(async () => {
	state.testDb = await createTestDb();
}, 60_000);
afterAll(async () => {
	await state.testDb?.close();
});
beforeEach(async () => {
	await state.testDb.db.delete(integration);
});

async function storedRow(kind: 'openai' | 'resend') {
	const [row] = await state.testDb.db.select().from(integration).where(eq(integration.kind, kind));
	return row;
}

const KEY = 'sk-proj-0123456789-WXYZ';

describe('write-only', () => {
	it('keeps the previous ciphertext when the key is null and only ever exposes the last 4', async () => {
		await saveIntegration('openai', { baseUrl: 'https://api.openai.com/v1', model: 'gpt-a' }, KEY);
		const before = await storedRow('openai');
		expect(before.secretCiphertext).not.toContain(KEY);

		await saveIntegration('openai', { baseUrl: 'https://api.openai.com/v1', model: 'gpt-b' }, null);
		const after = await storedRow('openai');
		expect(after.secretCiphertext).toBe(before.secretCiphertext);
		expect(after.config.model).toBe('gpt-b');
		expect((await getOpenAI())?.apiKey).toBe(KEY);

		await saveIntegration(
			'resend',
			{ fromAddress: 'site@x.dev', toAddress: 'me@x.dev' },
			're_live_ABCD9876'
		);
		const items = await listIntegrations();
		expect(items.map((i) => [i.kind, i.secretLast4])).toEqual([
			['openai', 'WXYZ'],
			['resend', '9876']
		]);
		for (const item of items) {
			expect(item).not.toHaveProperty('apiKey');
			expect(item).not.toHaveProperty('secretCiphertext');
			const serialized = JSON.stringify(item);
			expect(serialized).not.toContain(KEY);
			expect(serialized).not.toContain('re_live_ABCD9876');
			expect(serialized).not.toContain(before.secretCiphertext);
		}
	});

	it.each(['k', 'ab12', 're_1234', 'fifteen-chars-1'])(
		'keeps no hint of a key shorter than 16 characters (%s)',
		async (key) => {
			await saveIntegration('resend', { fromAddress: 'site@x.dev', toAddress: 'me@x.dev' }, key);
			const [item] = await listIntegrations();
			expect(item.secretLast4).toBe('');
			expect((await storedRow('resend')).secretLast4).toBe('');
			expect((await getResend())?.apiKey).toBe(key);
		}
	);

	it('keeps the last 4 of a key of 16 characters or more', async () => {
		await saveIntegration(
			'resend',
			{ fromAddress: 'site@x.dev', toAddress: 'me@x.dev' },
			'sixteen-chars-AB'
		);
		expect((await listIntegrations())[0].secretLast4).toBe('s-AB');
	});

	it('refuses a null key when no key was ever stored', async () => {
		await expect(
			saveIntegration('resend', { fromAddress: 'site@x.dev', toAddress: 'me@x.dev' }, null)
		).rejects.toThrow();
		expect(await getResend()).toBeNull();
	});
});

describe('base url', () => {
	it('rejects a non-https base URL and stores nothing', async () => {
		await expect(
			saveIntegration('openai', { baseUrl: 'http://evil.dev', model: 'gpt-a' }, KEY)
		).rejects.toThrow();
		expect(await storedRow('openai')).toBeUndefined();
	});

	it('strips the trailing slash', async () => {
		await saveIntegration('openai', { baseUrl: 'https://api.openai.com/v1/', model: 'gpt-a' }, KEY);
		expect((await storedRow('openai')).config.baseUrl).toBe('https://api.openai.com/v1');
		expect((await getOpenAI())?.baseUrl).toBe('https://api.openai.com/v1');
	});
});

describe('test connection', () => {
	it('calls {baseUrl}/models with the bearer key and a timeout, reduced to { ok, status }', async () => {
		await saveIntegration('openai', { baseUrl: 'https://llm.example/v1/', model: 'm' }, KEY);
		const fetchFn = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response('{"secret":"body"}', { status: 401 }))
		);

		const result = await testIntegration('openai', fetchFn);

		expect(result).toEqual({ ok: false, status: 401 });
		const [url, init] = fetchFn.mock.calls[0];
		expect(url).toBe('https://llm.example/v1/models');
		expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${KEY}`);
		expect(init?.signal).toBeInstanceOf(AbortSignal);
	});

	it('reports status 0 when the request fails', async () => {
		await saveIntegration(
			'resend',
			{ fromAddress: 'site@x.dev', toAddress: 'me@x.dev' },
			're_1234'
		);
		const fetchFn = vi.fn<typeof fetch>(() =>
			Promise.reject(new DOMException('timed out', 'TimeoutError'))
		);
		expect(await testIntegration('resend', fetchFn)).toEqual({ ok: false, status: 0 });
		expect(fetchFn.mock.calls[0][0]).toBe('https://api.resend.com/domains');
	});
});
