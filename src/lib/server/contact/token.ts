import { createHmac, timingSafeEqual } from 'node:crypto';
import { deriveKey } from '#lib/server/crypto/secrets.ts';

/** Fill-time window (Q14): faster than a human can type, or stale enough to be replayed. */
export const MIN_FILL_MS = 3_000;
export const MAX_FILL_MS = 2 * 60 * 60 * 1000;

let key: Buffer | undefined;

function sign(issuedAt: string): Buffer {
	key ??= deriveKey('contact-token');
	return createHmac('sha256', key).update(issuedAt).digest();
}

/** `'<ms epoch>.<b64url HMAC-SHA256(k_contact_token, ms epoch)>'`. */
export function issueToken(now: number = Date.now()): string {
	const t = String(now);
	return `${t}.${sign(t).toString('base64url')}`;
}

/** True when the signature is ours (timing-safe) and the token is 3 s – 2 h old at `now`. */
export function verifyToken(token: string, now: number = Date.now()): boolean {
	const dot = token.indexOf('.');
	const t = token.slice(0, dot);
	if (dot < 1 || !/^\d+$/.test(t)) return false;
	// Compare the canonical encodings: decoding first would ignore junk characters.
	const given = Buffer.from(token.slice(dot + 1));
	const expected = Buffer.from(sign(t).toString('base64url'));
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
	const age = now - Number(t);
	return age >= MIN_FILL_MS && age <= MAX_FILL_MS;
}
