import type { Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures.ts';

declare global {
	interface Window {
		__themeAtDcl?: string;
	}
}

async function themeAtDomContentLoaded(page: Page) {
	await page.addInitScript(() => {
		document.addEventListener('DOMContentLoaded', () => {
			window.__themeAtDcl = document.documentElement.dataset.theme ?? '';
		});
	});
	await page.goto('/', { waitUntil: 'domcontentloaded' });
	return page.evaluate(() => window.__themeAtDcl);
}

test('no flash: stored light theme applies before DOMContentLoaded', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('theme', 'light'));
	expect(await themeAtDomContentLoaded(page)).toBe('light');
});

test('no flash: nothing stored means dark', async ({ page }) => {
	expect(await themeAtDomContentLoaded(page)).toBe('dark');
});
