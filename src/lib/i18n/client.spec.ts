import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Locale } from './locale.ts';

/** Commits in the order they land; each load resolves only when its test releases it. */
const committed: Locale[] = [];
const pending = new Map<Locale, () => void>();

vi.mock('wuchale/load-utils', () => ({
	loadLocale: (locale: Locale) => {
		const { promise, resolve } = Promise.withResolvers<void>();
		pending.set(locale, () => {
			committed.push(locale);
			resolve();
		});
		return promise;
	}
}));
vi.mock('../../locales/main.loader.svelte.js', () => ({}));

const release = async (locale: Locale) => {
	await vi.waitFor(() => expect(pending.has(locale)).toBe(true));
	pending.get(locale)?.();
	pending.delete(locale);
};

describe('switchLocale', () => {
	beforeEach(() => {
		committed.length = 0;
		pending.clear();
		vi.resetModules();
	});

	it('commits switches in the order they were asked for: the last one wins', async () => {
		const { switchLocale } = await import('./client.ts');
		const first = switchLocale('pt-BR');
		const second = switchLocale('en');
		await release('pt-BR');
		await release('en');
		await Promise.all([first, second]);
		expect(committed).toEqual(['pt-BR', 'en']);
	});

	it('skips a locale that is already committed, judged by what was committed, not by the page', async () => {
		const { switchLocale } = await import('./client.ts');
		const first = switchLocale('en');
		await release('en');
		await first;
		// A navigation to pt-BR commits, then one back to en must commit again even if the page
		// it leaves still says en (the pt-BR navigation was superseded before it rendered).
		const toPt = switchLocale('pt-BR');
		await release('pt-BR');
		await toPt;
		const back = switchLocale('en');
		await release('en');
		await back;
		await switchLocale('en');
		expect(committed).toEqual(['en', 'pt-BR', 'en']);
	});
});
