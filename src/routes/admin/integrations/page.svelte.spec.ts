import { page } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { IntegrationView } from '#lib/server/integrations.ts';
import IntegrationsPage from './+page.svelte';

const state = vi.hoisted(() => ({ integrations: [] as IntegrationView[] }));

vi.mock('svelte-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('#lib/remote/admin-integrations.remote.ts', () => {
	const field = (name: string) => ({
		as: (type: string, value = '') => ({ name, type, value }),
		issues: () => undefined
	});
	const form = (names: string[]) => ({
		enhance: () => ({ method: 'POST' }),
		pending: 0,
		fields: Object.fromEntries(names.map((name) => [name, field(name)]))
	});
	return {
		getIntegrations: () => Promise.resolve(state.integrations),
		saveOpenAI: form(['baseUrl', 'model', '_apiKey']),
		saveResend: form(['fromAddress', 'toAddress', '_apiKey']),
		testConnection: vi.fn()
	};
});

const updatedAt = '2026-12-14T12:00:00.000Z';
const openaiStatus = page.getByTestId('key-status').first();
const resendStatus = page.getByTestId('key-status').last();

afterEach(() => {
	state.integrations = [];
});

describe('stored key status', () => {
	it('shows a stored key without a hint as stored, and an absent one as missing', async () => {
		state.integrations = [
			{
				kind: 'openai',
				config: { baseUrl: 'http://localhost:11434/v1', model: 'm' },
				secretLast4: '',
				updatedAt
			},
			{
				kind: 'resend',
				config: { fromAddress: 'a@x.dev', toAddress: 'b@x.dev' },
				secretLast4: 'WXYZ',
				updatedAt
			}
		];
		await render(IntegrationsPage);

		await expect
			.element(openaiStatus)
			.toHaveTextContent('Stored key: ••••. Leave blank to keep it.');
		await expect
			.element(page.getByLabelText('API key').first())
			.toHaveAttribute('placeholder', 'Replace key');
		await expect
			.element(page.getByRole('button', { name: 'Test connection' }).first())
			.toBeEnabled();
		await expect
			.element(resendStatus)
			.toHaveTextContent('Stored key: ••••WXYZ. Leave blank to keep it.');
	});

	it('says no key is stored when the integration has no row', async () => {
		await render(IntegrationsPage);

		await expect.element(openaiStatus).toHaveTextContent('No key stored yet.');
		await expect.element(resendStatus).toHaveTextContent('No key stored yet.');
		await expect
			.element(page.getByLabelText('API key').first())
			.toHaveAttribute('placeholder', 'Paste the key');
	});
});
