import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { dev } from '$app/env';
import { db } from '#lib/server/db/index.ts';
import { integration } from '#lib/server/db/schema.ts';
import { decryptSecret, encryptSecret } from '#lib/server/crypto/secrets.ts';

export type IntegrationKind = 'openai' | 'resend';
export type OpenAIConfig = { baseUrl: string; model: string; apiKey: string };
export type ResendConfig = { fromAddress: string; toAddress: string; apiKey: string };
export type IntegrationView = {
	kind: IntegrationKind;
	config: Record<string, string>;
	secretLast4: string;
	updatedAt: string;
};

const TEST_TIMEOUT_MS = 10_000;
/** Shorter keys keep no hint: their last 4 would be a quarter or more of the secret. */
const HINT_MIN_KEY_LENGTH = 16;
const RESEND_TEST_URL = 'https://api.resend.com/domains';

/**
 * `https:` only; `http://localhost` / `http://127.0.0.1` are accepted in dev. The trailing `/`
 * is stripped so `{baseUrl}/models` never doubles the slash.
 */
function normalizeBaseUrl(input: string): string {
	const url = new URL(input);
	const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	if (url.protocol !== 'https:' && !(dev && url.protocol === 'http:' && local)) {
		throw new Error('baseUrl must be an https: URL');
	}
	if (url.search || url.hash || url.username || url.password) {
		throw new Error('baseUrl must not carry credentials, a query or a fragment');
	}
	return url.href.replace(/\/+$/, '');
}

const nonBlank = v.pipe(v.string(), v.trim(), v.nonEmpty());

const openaiConfig = v.object({
	baseUrl: v.pipe(nonBlank, v.transform(normalizeBaseUrl)),
	model: nonBlank
});
const resendConfig = v.object({
	fromAddress: nonBlank,
	toAddress: v.pipe(nonBlank, v.email())
});

async function readRow(kind: IntegrationKind) {
	const [row] = await db
		.select({ config: integration.config, secretCiphertext: integration.secretCiphertext })
		.from(integration)
		.where(eq(integration.kind, kind));
	return row ?? null;
}

export async function getOpenAI(): Promise<OpenAIConfig | null> {
	const row = await readRow('openai');
	if (!row) return null;
	const { baseUrl, model } = row.config;
	return { baseUrl, model, apiKey: decryptSecret(row.secretCiphertext) };
}

export async function getResend(): Promise<ResendConfig | null> {
	const row = await readRow('resend');
	if (!row) return null;
	const { fromAddress, toAddress } = row.config;
	return { fromAddress, toAddress, apiKey: decryptSecret(row.secretCiphertext) };
}

/** Validates and stores the config. `apiKey = null` keeps the stored key (it must exist). */
export async function saveIntegration(
	kind: IntegrationKind,
	config: Record<string, string>,
	apiKey: string | null
): Promise<void> {
	const parsed: Record<string, string> =
		kind === 'openai' ? v.parse(openaiConfig, config) : v.parse(resendConfig, config);
	const now = new Date();

	if (apiKey === null) {
		const updated = await db
			.update(integration)
			.set({ config: parsed, updatedAt: now })
			.where(eq(integration.kind, kind))
			.returning({ kind: integration.kind });
		if (updated.length === 0) throw new Error(`No ${kind} API key is stored yet`);
		return;
	}

	const key = apiKey.trim();
	if (!key) throw new Error('apiKey must not be blank');
	const secret = {
		secretCiphertext: encryptSecret(key),
		secretLast4: key.length >= HINT_MIN_KEY_LENGTH ? key.slice(-4) : ''
	};
	await db
		.insert(integration)
		.values({ kind, config: parsed, ...secret, updatedAt: now })
		.onConflictDoUpdate({
			target: integration.kind,
			set: { config: parsed, ...secret, updatedAt: now }
		});
}

/**
 * Never selects the ciphertext: `secretLast4` is the only part of a key that leaves the server,
 * and it is `''` for keys under 16 characters. A listed row always has a stored key.
 */
export async function listIntegrations(): Promise<IntegrationView[]> {
	const rows = await db
		.select({
			kind: integration.kind,
			config: integration.config,
			secretLast4: integration.secretLast4,
			updatedAt: integration.updatedAt
		})
		.from(integration)
		.orderBy(integration.kind);
	return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
}

/**
 * Calls a cheap authenticated endpoint of the provider. Reduced to `{ ok, status }`; `status` is 0
 * when nothing is configured or the request failed or timed out. The provider body is never read.
 */
export async function testIntegration(
	kind: IntegrationKind,
	fetchFn: typeof fetch = fetch
): Promise<{ ok: boolean; status: number }> {
	const cfg = kind === 'openai' ? await getOpenAI() : await getResend();
	if (!cfg) return { ok: false, status: 0 };
	const url = 'baseUrl' in cfg ? `${cfg.baseUrl}/models` : RESEND_TEST_URL;
	try {
		const res = await fetchFn(url, {
			headers: { Authorization: `Bearer ${cfg.apiKey}` },
			signal: AbortSignal.timeout(TEST_TIMEOUT_MS)
		});
		await res.body?.cancel();
		return { ok: res.ok, status: res.status };
	} catch {
		return { ok: false, status: 0 };
	}
}
