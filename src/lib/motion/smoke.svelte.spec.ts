import { page } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import Smoke from './__smoke__/Smoke.svelte';

describe('svelte-motion and bits-ui on Kit 3', () => {
	it('mounts a MotionDiv and opens a Bits UI dialog', async () => {
		await render(Smoke);
		await expect.element(page.getByTestId('motion-box')).toBeVisible();
		await page.getByRole('button', { name: 'Open dialog' }).click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await expect.element(page.getByText('Dialog body')).toBeVisible();
	});
});
