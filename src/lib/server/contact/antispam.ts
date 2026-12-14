import { createHmac } from 'node:crypto';
import { deriveKey } from '#lib/server/crypto/secrets.ts';

/** Accepted messages per IP hash per rolling hour (Q14). */
export const IP_LIMIT_PER_HOUR = 3;
/** Emails per rolling 24 h; messages past the cap are stored but not emailed. */
export const DAILY_EMAIL_CAP = 50;

let key: Buffer | undefined;

/** 64 hex chars: HMAC-SHA256(k_ip_hash, ip). Raw IPs are never stored. */
export function hashIp(ip: string): string {
	key ??= deriveKey('ip-hash');
	return createHmac('sha256', key).update(ip).digest('hex');
}
