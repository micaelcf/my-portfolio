import type { Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures.ts';

// The blob cursor is the only three.js user; three.js marks itself with `__THREE__` (its revision
// global), which survives minification, so a script carrying it is the three.js chunk.

/** Resolves whether any script response so far contained three.js. */
function watchThree(page: Page): () => Promise<boolean> {
	const reads: Promise<boolean>[] = [];
	page.on('response', (response) => {
		if (response.request().resourceType() !== 'script') return;
		reads.push(
			response.text().then(
				(body) => body.includes('__THREE__'),
				() => false
			)
		);
	});
	return async () => (await Promise.all(reads)).some(Boolean);
}

/** Hydrated (the Now strip clock is client-only), then past the layout's idle callback. */
async function settled(page: Page) {
	await expect(page.locator('[data-now-strip] [data-local-time]')).not.toHaveText('--:--');
	await page.evaluate(() => {
		const { promise, resolve } = Promise.withResolvers<void>();
		requestIdleCallback(() => setTimeout(resolve, 500), { timeout: 2500 });
		return promise;
	});
	await page.waitForLoadState('networkidle');
}

const layer = (page: Page) => page.locator('[data-blob-cursor-layer]');

/** The loader listens for a move once the page is idle: keep moving, as a visitor would. */
async function moveUntilShown(page: Page) {
	let step = 0;
	await expect(async () => {
		step++;
		await page.mouse.move(200 + (step % 2) * 40, 200);
		await expect(layer(page)).toHaveCount(1, { timeout: 500 });
	}).toPass();
}

test('cursor: a fine pointer without reduced motion loads three.js after idle and a move, then shows the cursor @chromium', async ({
	page
}) => {
	const threeFetched = watchThree(page);
	await page.goto('/');
	await settled(page);
	// A still pointer never pays for the WebGL setup: it waits for the first move.
	expect(await threeFetched()).toBe(false);
	await expect(layer(page)).toHaveCount(0);

	await moveUntilShown(page);
	expect(await threeFetched()).toBe(true);
});

test('cursor: switched off, three.js is never fetched until the header toggle turns it on @chromium', async ({
	page
}) => {
	await page.addInitScript(() => localStorage.setItem('cursor', 'off'));
	const threeFetched = watchThree(page);
	await page.goto('/');
	await settled(page);
	expect(await threeFetched()).toBe(false);
	await expect(layer(page)).toHaveCount(0);

	const toggle = page.getByRole('button', { name: 'Blob cursor' });
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await moveUntilShown(page);
	expect(await threeFetched()).toBe(true);
});

test.describe('touch', () => {
	test.use({ contextOptions: { hasTouch: true } });

	test('cursor: a coarse pointer never fetches three.js @chromium', async ({ page }) => {
		const threeFetched = watchThree(page);
		await page.goto('/');
		expect(await page.evaluate(() => matchMedia('(pointer: fine)').matches)).toBe(false);
		await settled(page);
		expect(await threeFetched()).toBe(false);
		await expect(layer(page)).toHaveCount(0);
	});
});

test.describe('reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('cursor: reduced motion never fetches three.js @chromium', async ({ page }) => {
		const threeFetched = watchThree(page);
		await page.goto('/');
		await settled(page);
		expect(await threeFetched()).toBe(false);
		await expect(layer(page)).toHaveCount(0);
	});
});
