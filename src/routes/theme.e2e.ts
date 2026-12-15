import type { Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures.ts';

declare global {
	interface Window {
		__themeAtBody?: string;
	}
}

/**
 * The theme `<html>` carried when the parser inserted `<body>`. A document is render-blocked until
 * its body exists (HTML spec, "allows adding render-blocking elements"), so this is the theme of the
 * first frame that can paint. A mutation log from document start keeps the exact order of the
 * theme writes and the body insertion; a theme that only changes later (a dark frame, then light)
 * shows up as an attribute record after the body.
 */
async function themeAtFirstFrame(page: Page) {
	await page.addInitScript(() => {
		const records: MutationRecord[] = [];
		const observer = new MutationObserver((batch) => records.push(...batch));
		observer.observe(document, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-theme'],
			attributeOldValue: true
		});
		document.addEventListener('DOMContentLoaded', () => {
			records.push(...observer.takeRecords());
			observer.disconnect();
			const body = document.body;
			const inserted = records.findIndex(
				(record) => record.type === 'childList' && [...record.addedNodes].includes(body)
			);
			if (inserted === -1) {
				window.__themeAtBody = 'body inserted before the init script';
				return;
			}
			const laterWrite = records
				.slice(inserted + 1)
				.find(
					(record) => record.type === 'attributes' && record.target === document.documentElement
				);
			window.__themeAtBody = laterWrite
				? (laterWrite.oldValue ?? '')
				: (document.documentElement.dataset.theme ?? '');
		});
	});
	await page.goto('/', { waitUntil: 'domcontentloaded' });
	return page.evaluate(() => window.__themeAtBody);
}

test('no flash: stored light theme is set before the first frame @chromium', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('theme', 'light'));
	expect(await themeAtFirstFrame(page)).toBe('light');
});

test('no flash: nothing stored means dark from the first frame @chromium', async ({ page }) => {
	expect(await themeAtFirstFrame(page)).toBe('dark');
});
