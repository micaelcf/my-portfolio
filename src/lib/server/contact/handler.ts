import { and, count, eq, gt } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { ORIGIN } from '$app/env/private';
import type { ContactData } from '#lib/contact/schema.svelte.ts';
import * as schema from '#lib/server/db/schema.ts';
import type { ResendConfig } from '#lib/server/integrations.ts';
import { DAILY_EMAIL_CAP, IP_LIMIT_PER_HOUR, hashIp } from './antispam.ts';
import { verifyToken } from './token.ts';

const { contactMessage } = schema;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RESEND_TIMEOUT_MS = 10_000;
const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

export type ContactDeps = {
	db: PostgresJsDatabase<typeof schema>;
	/** Epoch ms. */
	now: () => number;
	/** Client address; may throw (then every such request shares the `'unknown'` bucket). */
	ip: () => string;
	fetch: typeof fetch;
	getResend: () => Promise<ResendConfig | null>;
};

/** `rate_limited` is the only rejection a visitor ever sees; bots get `{ ok: true }`. */
export type ContactResult = { ok: true } | { ok: false; reason: 'rate_limited' };

/** contract/contact.md "Handler algorithm", steps 1–8. */
export async function handleContact(input: ContactData, deps: ContactDeps): Promise<ContactResult> {
	const { db } = deps;
	const now = deps.now();

	// 1–2: silent bot rejections, nothing stored.
	if (input.website !== '') return { ok: true };
	if (!verifyToken(input.token, now)) return { ok: true };

	// 3
	let ip: string;
	try {
		ip = deps.ip();
	} catch {
		ip = 'unknown';
	}
	const ipHash = hashIp(ip);

	// 4
	const [{ recent }] = await db
		.select({ recent: count() })
		.from(contactMessage)
		.where(
			and(eq(contactMessage.ipHash, ipHash), gt(contactMessage.createdAt, new Date(now - HOUR_MS)))
		);
	if (recent >= IP_LIMIT_PER_HOUR) return { ok: false, reason: 'rate_limited' };

	// 5: saved before any email attempt, so a delivery failure never loses the message.
	const [{ id }] = await db
		.insert(contactMessage)
		.values({
			name: input.name,
			email: input.email,
			message: input.message,
			locale: input.locale,
			ipHash,
			notified: false,
			createdAt: new Date(now)
		})
		.returning({ id: contactMessage.id });

	// 6
	const [{ daily }] = await db
		.select({ daily: count() })
		.from(contactMessage)
		.where(gt(contactMessage.createdAt, new Date(now - DAY_MS)));
	if (daily > DAILY_EMAIL_CAP) return { ok: true };

	// 7
	const resend = await deps.getResend();
	if (!resend) return { ok: true };
	try {
		const res = await deps.fetch(RESEND_EMAILS_URL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${resend.apiKey}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				from: resend.fromAddress,
				to: resend.toAddress,
				reply_to: input.email,
				subject: `Portfolio contact — ${input.name}`,
				text: `${input.message}\n\n—\nLocale: ${input.locale}\nInbox: ${ORIGIN}/admin/inbox/${id}`
			}),
			signal: AbortSignal.timeout(RESEND_TIMEOUT_MS)
		});
		await res.body?.cancel();
		if (res.ok) {
			await db.update(contactMessage).set({ notified: true }).where(eq(contactMessage.id, id));
		} else {
			console.error(`contact: email delivery failed with status ${res.status}`);
		}
	} catch (error) {
		console.error(`contact: email delivery failed (${(error as Error).name})`);
	}

	// 8
	return { ok: true };
}
