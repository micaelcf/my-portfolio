import { invalid } from '@sveltejs/kit';
import { command, form, getRequestEvent } from '$app/server';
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

/**
 * Fill-time token, requested by the form when it scrolls into view and refreshed while it stays
 * open; never baked into ISR HTML. A `command`, not a `query`: every call must mint a new token,
 * and a query read can be answered from Kit's client cache with an old one.
 */
export const contactToken = command(() => issueToken());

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
