import { invalid } from '@sveltejs/kit';
import { form, getRequestEvent, query } from '$app/server';
import { runWithLocale } from 'wuchale/load-utils/server';
import {
	contactSchema,
	rateLimitedMessage,
	type ContactInput
} from '#lib/contact/schema.svelte.ts';
import { db } from '#lib/server/db/index.ts';
import { handleContact } from '#lib/server/contact/handler.ts';
import { issueToken } from '#lib/server/contact/token.ts';
import { getResend } from '#lib/server/integrations.ts';

/** Fill-time token. Fetched when the form scrolls into view, never baked into ISR HTML. */
export const contactToken = query(() => issueToken());

/**
 * Thin wrapper over `handleContact`. Validation is "unchecked" at the Kit level so the schema
 * (and its messages) is built inside the locale of the hidden `locale` field: remote URLs carry
 * no `/pt` prefix, so `handleI18n` alone would always answer in English.
 */
export const sendContact = form('unchecked', async (raw: ContactInput) => {
	const locale = raw.locale === 'pt-BR' ? 'pt-BR' : 'en';
	return runWithLocale(locale, async () => {
		const validated = await contactSchema()['~standard'].validate(raw);
		if (validated.issues) invalid(...validated.issues);

		const event = getRequestEvent();
		const result = await handleContact(validated.value, {
			db,
			now: Date.now,
			ip: () => event.getClientAddress(),
			fetch,
			getResend
		});
		if (!result.ok) invalid(rateLimitedMessage());
		return { ok: true as const };
	});
});
