import { expect, test } from '../e2e/fixtures.ts';

// RF-019: `track()` forwards to `window.va`, which only exists once the analytics script is injected.
test('analytics is injected after hydration on the public site', async ({ page }) => {
	await page.goto('/', { waitUntil: 'networkidle' });
	await expect
		.poll(() => page.evaluate(() => typeof (window as { va?: unknown }).va))
		.toBe('function');
	await expect
		.poll(() => page.evaluate(() => typeof (window as { si?: unknown }).si))
		.toBe('function');
});
