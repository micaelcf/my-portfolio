import { track } from '#lib/analytics.ts';
import { page } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import ThemeToggle from './ThemeToggle.svelte';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn() }));

const root = document.documentElement;

beforeEach(() => {
	vi.mocked(track).mockClear();
	localStorage.removeItem('theme');
	root.dataset.theme = 'dark';
});

afterEach(() => {
	localStorage.removeItem('theme');
	root.dataset.theme = 'dark';
});

describe('ThemeToggle', () => {
	it('flips data-theme dark ↔ light, persists localStorage.theme and tracks theme_toggle', async () => {
		await render(ThemeToggle);
		const button = page.getByRole('button', { name: /switch to light theme/i });

		await button.click();
		expect(root.dataset.theme).toBe('light');
		expect(localStorage.getItem('theme')).toBe('light');
		expect(track).toHaveBeenCalledTimes(1);
		expect(vi.mocked(track).mock.calls[0][0]).toBe('theme_toggle');

		await page.getByRole('button', { name: /switch to dark theme/i }).click();
		expect(root.dataset.theme).toBe('dark');
		expect(localStorage.getItem('theme')).toBe('dark');
		expect(track).toHaveBeenCalledTimes(2);
		expect(vi.mocked(track).mock.calls[1][0]).toBe('theme_toggle');
	});

	it('starts from the theme already applied to <html>', async () => {
		root.dataset.theme = 'light';
		await render(ThemeToggle);
		await page.getByRole('button', { name: /switch to dark theme/i }).click();
		expect(root.dataset.theme).toBe('dark');
		expect(localStorage.getItem('theme')).toBe('dark');
	});
});
