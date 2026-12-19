import { page } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emulateReducedMotion, resetEmulation } from '#lib/motion/testing.ts';
import ScrollTop from './ScrollTop.svelte';

let spacer: HTMLElement;

beforeEach(async () => {
	// Instant scrolling, so positions are final right after the click.
	await emulateReducedMotion(true);
	spacer = document.createElement('div');
	spacer.style.height = `${window.innerHeight * 4}px`;
	document.body.append(spacer);
});

afterEach(async () => {
	spacer.remove();
	window.scrollTo(0, 0);
	await resetEmulation();
});

const button = () => document.querySelector<HTMLButtonElement>('.scroll-top')!;

describe('ScrollTop', () => {
	it('stays out of reach (inert, no goo) until the visitor is a viewport down', async () => {
		await render(ScrollTop);
		window.scrollTo(0, window.innerHeight / 2);
		await expect.poll(() => window.scrollY).toBe(window.innerHeight / 2);
		expect(button().inert).toBe(true);
		expect(button().hasAttribute('data-goo')).toBe(false);

		window.scrollTo(0, window.innerHeight * 2);
		await expect.poll(() => button().inert).toBe(false);
		expect(button().hasAttribute('data-goo')).toBe(true);
		await expect.element(page.getByRole('button', { name: 'Back to top' })).toBeVisible();
	});

	it('scrolls to the top and restarts focus from the start of the page', async () => {
		await render(ScrollTop);
		window.scrollTo(0, window.innerHeight * 2);
		const back = page.getByRole('button', { name: 'Back to top' });
		await back.click();
		await expect.poll(() => window.scrollY).toBe(0);
		expect(document.activeElement).toBe(document.body);
		expect(document.body.hasAttribute('tabindex')).toBe(false);
		await expect.poll(() => button().inert).toBe(true);
	});
});
