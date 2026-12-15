import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vite-plus/test';
import { decryptSecret, deriveKey, encryptSecret } from './secrets.ts';

const env = vi.hoisted(() => ({
	BETTER_AUTH_SECRET: 'a'.repeat(48),
	INTEGRATIONS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64')
}));
vi.mock('$app/env/private', () => env);

const TOKEN = /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/;
const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Every token obtained by replacing the character at one position of one segment with another. */
function flips(token: string, segmentIndex: number): string[] {
	const parts = token.split('.');
	const seg = parts[segmentIndex];
	return [...seg].map((ch, i) => {
		const other = B64URL[(B64URL.indexOf(ch) + 1) % B64URL.length];
		const next = [...parts];
		next[segmentIndex] = seg.slice(0, i) + other + seg.slice(i + 1);
		return next.join('.');
	});
}

describe('roundtrip', () => {
	it.each([
		['ASCII', 'sk-proj-abc123XYZ_test-key'],
		['emoji', 'clé 🔑🚀 秘密']
	])('decrypts what it encrypted (%s)', (_label, plain) => {
		const token = encryptSecret(plain);
		expect(token).toMatch(TOKEN);
		expect(token).not.toContain(plain);
		expect(decryptSecret(token)).toBe(plain);
	});

	it('produces a different token for each encryption of the same input', () => {
		const a = encryptSecret('same-secret');
		const b = encryptSecret('same-secret');
		expect(a).not.toBe(b);
		expect(decryptSecret(a)).toBe('same-secret');
		expect(decryptSecret(b)).toBe('same-secret');
	});
});

describe('tamper', () => {
	const token = encryptSecret('re_live_0123456789abcdef');

	it('throws when any single character of the ciphertext segment is flipped', () => {
		const tampered = flips(token, 3);
		expect(tampered.length).toBeGreaterThan(0);
		for (const t of tampered) expect(() => decryptSecret(t), t).toThrow();
	});

	it('throws when any single character of the tag segment is flipped', () => {
		const tampered = flips(token, 2);
		expect(tampered.length).toBeGreaterThan(0);
		for (const t of tampered) expect(() => decryptSecret(t), t).toThrow();
	});

	it('throws on a v2. prefix', () => {
		expect(() => decryptSecret(`v2.${token.slice(3)}`)).toThrow();
	});

	it('throws when the token was encrypted under another key', async () => {
		// The module reads its key at load time, so another key needs a fresh module instance.
		vi.resetModules();
		vi.doMock('$app/env/private', () => ({
			...env,
			INTEGRATIONS_ENCRYPTION_KEY: randomBytes(32).toString('base64')
		}));
		const other = await import('./secrets.ts');
		expect(() => other.decryptSecret(token)).toThrow();
		vi.doUnmock('$app/env/private');
	});
});

describe('derived keys', () => {
	it('derives 32-byte keys that are deterministic and distinct per label', () => {
		const contact = deriveKey('contact-token');
		const ip = deriveKey('ip-hash');
		expect(contact).toHaveLength(32);
		expect(ip).toHaveLength(32);
		expect(deriveKey('contact-token').equals(contact)).toBe(true);
		expect(deriveKey('ip-hash').equals(ip)).toBe(true);
		expect(contact.equals(ip)).toBe(false);
	});

	it('depends on BETTER_AUTH_SECRET', async () => {
		// Another env value needs a fresh module instance.
		vi.resetModules();
		vi.doMock('$app/env/private', () => ({ ...env, BETTER_AUTH_SECRET: 'b'.repeat(48) }));
		const other = await import('./secrets.ts');
		expect(other.deriveKey('contact-token').equals(deriveKey('contact-token'))).toBe(false);
		vi.doUnmock('$app/env/private');
	});
});
