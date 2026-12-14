import * as v from 'valibot';
import { loadLocales, runWithLocale } from 'wuchale/load-utils/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import * as main from '../../locales/main.loader.server.svelte.js';
import { contactSchema, type ContactInput } from './schema.svelte.ts';

beforeAll(async () => {
	await loadLocales(main.key, main.loadCount, main.loadCatalog, ['en', 'pt-BR']);
});

const valid: ContactInput = {
	name: 'Ana Souza',
	email: 'ana@example.com',
	message: 'Hello, I would like to talk about a project.',
	locale: 'en',
	token: '1.sig',
	website: ''
};

function issuesIn(locale: 'en' | 'pt-BR', input: ContactInput) {
	return runWithLocale(locale, () => {
		const result = v.safeParse(contactSchema(), input);
		return result.success ? [] : result.issues;
	});
}

const rejected: [string, Partial<ContactInput>, keyof ContactInput][] = [
	['empty name', { name: '' }, 'name'],
	['name with \\n', { name: 'Ana\nSouza' }, 'name'],
	['email a@b', { email: 'a@b' }, 'email'],
	['email with \\r', { email: 'ana@example.com\r' }, 'email'],
	['message of 9 chars', { message: '123456789' }, 'message'],
	['message of 5001 chars', { message: 'x'.repeat(5001) }, 'message']
];

describe('contact schema', () => {
	it('accepts a valid submission and trims it', () => {
		const result = v.safeParse(contactSchema(), { ...valid, name: '  Ana Souza  ' });
		expect(result.success).toBe(true);
		expect(result.output).toMatchObject({ name: 'Ana Souza' });
	});

	it('accepts boundary lengths (10 and 5000 chars)', () => {
		for (const message of ['x'.repeat(10), 'x'.repeat(5000)]) {
			expect(v.safeParse(contactSchema(), { ...valid, message }).success).toBe(true);
		}
	});

	it.each(rejected)('rejects %s with localized messages', async (_label, patch, field) => {
		const input = { ...valid, ...patch };
		const en = await issuesIn('en', input);
		const pt = await issuesIn('pt-BR', input);

		expect(en.length).toBeGreaterThan(0);
		expect(en.every((i) => v.getDotPath(i) === field)).toBe(true);
		expect(pt.map((i) => v.getDotPath(i))).toEqual(en.map((i) => v.getDotPath(i)));
		expect(en[0].message).not.toBe('');
		expect(pt[0].message).not.toBe('');
		expect(pt[0].message).not.toBe(en[0].message);
	});
});
