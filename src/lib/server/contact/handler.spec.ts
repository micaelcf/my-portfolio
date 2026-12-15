import { count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { ContactData } from '#lib/contact/schema.svelte.ts';
import { contactMessage, integration } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { getResend, saveIntegration } from '#lib/server/integrations.ts';
import { handleContact, type ContactDeps } from './handler.ts';
import { issueToken } from './token.ts';

const state = vi.hoisted(() => ({ testDb: undefined as unknown as TestDb }));
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://micaelcf.test',
	BETTER_AUTH_SECRET: 'c'.repeat(48),
	INTEGRATIONS_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString('base64')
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
	await state.testDb.db.delete(contactMessage);
	await state.testDb.db.delete(integration);
	vi.restoreAllMocks();
});

const T0 = Date.UTC(2026, 11, 14, 12, 0, 0);
const SEC = 1000;
const MIN = 60 * SEC;
const RESEND_KEY = 're_live_secret_KEY9';

function input(patch: Partial<ContactData> = {}, issuedAt = T0): ContactData {
	return {
		name: 'Ana Souza',
		email: 'ana@example.com',
		message: 'Hello! I would like to talk about a project.',
		locale: 'pt-BR',
		token: issueToken(issuedAt),
		website: '',
		...patch
	};
}

function okFetch() {
	return vi.fn<typeof fetch>(() => Promise.resolve(new Response('{"id":"x"}', { status: 200 })));
}

function deps(patch: Partial<ContactDeps> = {}): ContactDeps {
	return {
		db: state.testDb.db,
		now: () => T0 + 5 * SEC,
		ip: () => '203.0.113.7',
		fetch: okFetch(),
		getResend,
		...patch
	};
}

async function rows() {
	return state.testDb.db.select().from(contactMessage);
}

async function configureResend() {
	await saveIntegration(
		'resend',
		{ fromAddress: 'Portfolio <site@micaelcf.test>', toAddress: 'owner@micaelcf.test' },
		RESEND_KEY
	);
}

describe('honeypot', () => {
	it('returns success and stores nothing when the honeypot is filled', async () => {
		const fetchFn = okFetch();
		const result = await handleContact(
			input({ website: 'https://spam.example' }),
			deps({ fetch: fetchFn })
		);
		expect(result).toEqual({ ok: true });
		expect(await rows()).toHaveLength(0);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('fill time', () => {
	const tampered = (() => {
		const token = issueToken(T0);
		const i = token.indexOf('.') + 5;
		return token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
	})();

	it.each([
		['aged 2 s', input(), T0 + 2 * SEC],
		['aged 3 h', input(), T0 + 3 * 60 * MIN],
		['with a modified signature', input({ token: tampered }), T0 + 5 * SEC],
		[
			'with a signature for another time',
			input({ token: `${T0 - 10 * SEC}.${issueToken(T0).split('.')[1]}` }),
			T0 + 5 * SEC
		],
		['missing', input({ token: '' }), T0 + 5 * SEC]
	])('silently drops a token %s', async (_label, data, now) => {
		const result = await handleContact(data, deps({ now: () => now }));
		expect(result).toEqual({ ok: true });
		expect(await rows()).toHaveLength(0);
	});

	it('accepts a token aged 5 s', async () => {
		const result = await handleContact(input(), deps({ now: () => T0 + 5 * SEC }));
		expect(result).toEqual({ ok: true });
		expect(await rows()).toHaveLength(1);
	});
});

describe('rate limit', () => {
	it('holds the hourly limit when submissions from one IP arrive in parallel', async () => {
		const results = await Promise.all(
			Array.from({ length: 8 }, () => handleContact(input(), deps()))
		);

		expect(results.filter((r) => r.ok)).toHaveLength(3);
		expect(results.filter((r) => !r.ok)).toHaveLength(5);
		expect(await rows()).toHaveLength(3);
	});

	it('rejects the 4th accepted submission from the same IP within 60 min, not from another IP', async () => {
		for (let i = 0; i < 3; i++) {
			const now = T0 + (5 + i * 10) * MIN;
			const result = await handleContact(input({}, now - 5 * SEC), deps({ now: () => now }));
			expect(result).toEqual({ ok: true });
		}

		const fourthAt = T0 + 50 * MIN;
		const fourth = await handleContact(
			input({}, fourthAt - 5 * SEC),
			deps({ now: () => fourthAt })
		);
		expect(fourth).toEqual({ ok: false, reason: 'rate_limited' });
		expect(await rows()).toHaveLength(3);

		const other = await handleContact(
			input({}, fourthAt - 5 * SEC),
			deps({ now: () => fourthAt, ip: () => '198.51.100.23' })
		);
		expect(other).toEqual({ ok: true });
		expect(await rows()).toHaveLength(4);
	});

	it('lets the same IP through again once the oldest message is over an hour old', async () => {
		for (let i = 0; i < 3; i++) {
			const now = T0 + i * MIN;
			await handleContact(input({}, now - 5 * SEC), deps({ now: () => now }));
		}
		const later = T0 + 61 * MIN;
		const result = await handleContact(input({}, later - 5 * SEC), deps({ now: () => later }));
		expect(result).toEqual({ ok: true });
		expect(await rows()).toHaveLength(4);
	});
});

describe('ip hash', () => {
	it('stores 64 hex chars that do not contain the raw IP', async () => {
		await handleContact(input(), deps({ ip: () => '203.0.113.7' }));
		const [row] = await rows();
		expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
		expect(row.ipHash).not.toContain('203.0.113.7');
		expect(row.ipHash).not.toContain('203');
	});

	it('hashes "unknown" when the client address is unavailable', async () => {
		await handleContact(
			input(),
			deps({
				ip: () => {
					throw new Error('no address');
				}
			})
		);
		await handleContact(input(), deps({ ip: () => 'unknown' }));
		const [a, b] = await rows();
		expect(a.ipHash).toMatch(/^[0-9a-f]{64}$/);
		expect(a.ipHash).toBe(b.ipHash);
	});
});

describe('delivery', () => {
	it('stores the message before calling Resend; a 500 leaves notified = false and still succeeds', async () => {
		await configureResend();
		const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
		const seenAtCall: { n: number; notified: boolean }[] = [];
		const fetchFn = vi.fn<typeof fetch>(async () => {
			const current = await rows();
			seenAtCall.push({ n: current.length, notified: current[0]?.notified });
			return new Response('{"message":"internal"}', { status: 500 });
		});

		const result = await handleContact(input(), deps({ fetch: fetchFn }));

		expect(result).toEqual({ ok: true });
		expect(fetchFn).toHaveBeenCalledTimes(1);
		expect(seenAtCall).toEqual([{ n: 1, notified: false }]);
		const [row] = await rows();
		expect(row.notified).toBe(false);
		const logged = JSON.stringify(errors.mock.calls);
		expect(logged).not.toContain(RESEND_KEY);
		expect(logged).not.toContain('ana@example.com');
	});

	it('keeps notified = false when Resend is unreachable', async () => {
		await configureResend();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('fetch failed')));
		expect(await handleContact(input(), deps({ fetch: fetchFn }))).toEqual({ ok: true });
		expect((await rows())[0].notified).toBe(false);
	});

	it('sets notified = true on a Resend 200', async () => {
		await configureResend();
		const fetchFn = okFetch();
		expect(await handleContact(input(), deps({ fetch: fetchFn }))).toEqual({ ok: true });
		expect(fetchFn).toHaveBeenCalledTimes(1);
		expect((await rows())[0].notified).toBe(true);
	});

	it('stores the message and sends nothing when Resend is not configured', async () => {
		const fetchFn = okFetch();
		expect(await handleContact(input(), deps({ fetch: fetchFn }))).toEqual({ ok: true });
		expect(fetchFn).not.toHaveBeenCalled();
		expect(await rows()).toHaveLength(1);
	});
});

describe('payload', () => {
	it('sends reply_to = sender, to/from from the config and the decrypted key as bearer', async () => {
		await configureResend();
		const fetchFn = okFetch();
		await handleContact(input(), deps({ fetch: fetchFn }));

		const [url, init] = fetchFn.mock.calls[0];
		expect(url).toBe('https://api.resend.com/emails');
		expect(init?.method).toBe('POST');
		const headers = new Headers(init?.headers);
		expect(headers.get('authorization')).toBe(`Bearer ${RESEND_KEY}`);
		const rawBody = init?.body;
		if (typeof rawBody !== 'string') throw new Error('expected a JSON string body');
		const body = JSON.parse(rawBody) as Record<string, string>;
		expect(body).toMatchObject({
			reply_to: 'ana@example.com',
			to: 'owner@micaelcf.test',
			from: 'Portfolio <site@micaelcf.test>',
			subject: 'Portfolio contact — Ana Souza'
		});
		const [row] = await rows();
		expect(body.text).toContain('Hello! I would like to talk about a project.');
		expect(body.text).toContain('pt-BR');
		expect(body.text).toContain(`https://micaelcf.test/admin/inbox/${row.id}`);
	});
});

describe('daily cap', () => {
	async function seed(n: number) {
		const createdAt = new Date(T0 - 60 * MIN);
		await state.testDb.db.insert(contactMessage).values(
			Array.from({ length: n }, (_, i) => ({
				name: `Sender ${i}`,
				email: `s${i}@example.com`,
				message: 'An earlier message.',
				locale: 'en',
				ipHash: `seed-${i}`,
				createdAt
			}))
		);
	}

	it('stores but does not email once 50 messages arrived in the last 24 h', async () => {
		await configureResend();
		await seed(50);
		const fetchFn = okFetch();

		expect(await handleContact(input(), deps({ fetch: fetchFn }))).toEqual({ ok: true });

		expect(fetchFn).not.toHaveBeenCalled();
		const [{ n }] = await state.testDb.db
			.select({ n: count() })
			.from(contactMessage)
			.where(eq(contactMessage.email, 'ana@example.com'));
		expect(n).toBe(1);
		expect(await rows()).toHaveLength(51);
	});

	it('emails exactly the messages that fit under the cap when they arrive in parallel', async () => {
		await configureResend();
		await seed(48);
		const fetchFn = okFetch();

		const results = await Promise.all(
			Array.from({ length: 6 }, (_, i) =>
				handleContact(input(), deps({ fetch: fetchFn, ip: () => `198.51.100.${i}` }))
			)
		);

		expect(results).toEqual(Array.from({ length: 6 }, () => ({ ok: true })));
		expect(await rows()).toHaveLength(54);
		expect(fetchFn).toHaveBeenCalledTimes(2);
	});

	it('still emails the 50th message of the day', async () => {
		await configureResend();
		await seed(49);
		const fetchFn = okFetch();
		await handleContact(input(), deps({ fetch: fetchFn }));
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});
});
