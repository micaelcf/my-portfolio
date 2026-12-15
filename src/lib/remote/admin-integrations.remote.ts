import { invalid } from '@sveltejs/kit';
import * as v from 'valibot';
import { command, form, query } from '$app/server';
import { requireOwner } from '#lib/server/auth/guard.ts';
import {
	listIntegrations,
	saveIntegration,
	testIntegration,
	type IntegrationKind
} from '#lib/server/integrations.ts';

const required = (label: string) =>
	v.pipe(v.string(), v.trim(), v.nonEmpty(`${label} is required`));

/** Blank means "keep the stored key". The leading `_` keeps the value out of form round-trips. */
const apiKey = v.pipe(v.string(), v.trim());

/** Config plus the last 4 characters of each key; the key itself never leaves the server. */
export const getIntegrations = query(() => {
	requireOwner();
	return listIntegrations();
});

/** Saving without a key is only possible when one is already stored. */
async function save(
	kind: IntegrationKind,
	config: Record<string, string>,
	key: string,
	keyIssue: () => never
): Promise<void> {
	if (!key && !(await listIntegrations()).some((i) => i.kind === kind)) keyIssue();
	await saveIntegration(kind, config, key || null);
	void getIntegrations().refresh();
}

export const saveOpenAI = form(
	v.object({
		baseUrl: v.pipe(
			required('Base URL'),
			v.url('Enter a full URL, e.g. https://api.openai.com/v1')
		),
		model: required('Model'),
		_apiKey: apiKey
	}),
	async ({ baseUrl, model, _apiKey }, issue) => {
		requireOwner();
		try {
			await save('openai', { baseUrl, model }, _apiKey, () =>
				invalid(issue._apiKey('Enter an API key'))
			);
		} catch (e) {
			// `saveIntegration` enforces the https-only rule (contract/auth.md) with these messages.
			if (e instanceof Error && e.message.startsWith('baseUrl must')) {
				invalid(issue.baseUrl('Use an https:// URL without credentials, query or fragment'));
			}
			throw e;
		}
	}
);

export const saveResend = form(
	v.object({
		fromAddress: required('From address'),
		toAddress: v.pipe(required('To address'), v.email('Enter a valid email address')),
		_apiKey: apiKey
	}),
	async ({ fromAddress, toAddress, _apiKey }, issue) => {
		requireOwner();
		await save('resend', { fromAddress, toAddress }, _apiKey, () =>
			invalid(issue._apiKey('Enter an API key'))
		);
	}
);

/** One cheap authenticated provider call, reduced to `{ ok, status }` (status 0 = unreachable). */
export const testConnection = command(v.picklist(['openai', 'resend']), (kind) => {
	requireOwner();
	return testIntegration(kind);
});
