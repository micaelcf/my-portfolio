import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { BETTER_AUTH_SECRET, INTEGRATIONS_ENCRYPTION_KEY } from '$app/env/private';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** 32 bytes; `src/env.ts` rejects any other length at startup. */
const key = Buffer.from(INTEGRATIONS_ENCRYPTION_KEY, 'base64');

/** Encrypts with a fresh IV: `'v1.<iv>.<tag>.<ct>'`, each segment base64url. */
export function encryptSecret(plain: string): string {
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
	const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `${VERSION}.${iv.toString('base64url')}.${tag.toString('base64url')}.${ct.toString('base64url')}`;
}

/** Strict base64url: rejects segments that do not re-encode to themselves (non-canonical or junk). */
function segment(value: string, bytes?: number): Buffer {
	const buf = Buffer.from(value, 'base64url');
	if (buf.toString('base64url') !== value || (bytes !== undefined && buf.length !== bytes)) {
		throw new Error('Malformed secret token');
	}
	return buf;
}

/** Throws on an unknown version, a malformed token or any tampering (GCM auth failure). */
export function decryptSecret(token: string): string {
	const parts = token.split('.');
	if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Unsupported secret token');
	const iv = segment(parts[1], IV_BYTES);
	const tag = segment(parts[2], TAG_BYTES);
	const ct = segment(parts[3]);
	const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
	decipher.setAuthTag(tag);
	return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

/** HKDF-SHA256 subkey of `BETTER_AUTH_SECRET` (no extra env vars): 32 bytes per label. */
export function deriveKey(label: 'contact-token' | 'ip-hash'): Buffer {
	return Buffer.from(hkdfSync('sha256', BETTER_AUTH_SECRET, 'portfolio-v1', label, 32));
}
