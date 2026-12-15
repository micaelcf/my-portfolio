import { afterEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emulateReducedMotion, resetEmulation, sleep } from '#lib/motion/testing.ts';
import CountUp from './CountUp.svelte';

const hosts: HTMLElement[] = [];

/** A box at `top` px from the top of the document (beyond the viewport when large). */
function box(top: number): HTMLElement {
	const host = document.createElement('div');
	host.style.cssText = `position:absolute;left:0;top:${top}px;width:300px;height:60px`;
	document.body.append(host);
	hosts.push(host);
	return host;
}

const numberIn = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-count-up]')!;

/** Polls the shown text every frame for `ms`, so intermediate values are observed. */
async function watch(el: HTMLElement, ms: number): Promise<string[]> {
	const seen: string[] = [];
	const end = performance.now() + ms;
	while (performance.now() < end) {
		seen.push(el.textContent ?? '');
		const { promise, resolve } = Promise.withResolvers<void>();
		requestAnimationFrame(() => resolve());
		await promise;
	}
	return seen;
}

afterEach(async () => {
	for (const host of hosts.splice(0)) host.remove();
	window.scrollTo(0, 0);
	await resetEmulation();
});

describe('CountUp', () => {
	it('counts up from 0 when visible and ends exactly on the formatted target', async () => {
		const host = box(0);
		await render(CountUp, { target: host, props: { value: 12345, locale: 'en' } });
		const el = numberIn(host);

		const seen = await watch(el, 2000);
		expect(seen[0]).toBe('0');
		expect(seen.some((text) => text !== '0' && text !== '12,345')).toBe(true);
		expect(seen.at(-1)).toBe('12,345');
		await expect.poll(() => getComputedStyle(el).visibility).toBe('visible');
	});

	it('never shows a number larger than the target on the way up', async () => {
		const host = box(0);
		await render(CountUp, { target: host, props: { value: 87, locale: 'en', suffix: '+' } });
		const seen = await watch(numberIn(host), 1800);
		const values = seen.map((text) => Number(text.replace('+', '')));
		expect(values.every((n, i) => n <= 87 && (i === 0 || n >= values[i - 1]))).toBe(true);
		expect(seen.at(-1)).toBe('87+');
	});

	it('waits at 0 until it scrolls into view', async () => {
		const host = box(window.innerHeight + 2000);
		await render(CountUp, { target: host, props: { value: 42, locale: 'en' } });
		const el = numberIn(host);

		await sleep(400);
		expect(el.textContent).toBe('0');

		host.scrollIntoView();
		await expect.poll(() => el.textContent, { timeout: 3000 }).toBe('42');
	});

	it('shows the final value immediately under reduced motion', async () => {
		await emulateReducedMotion(true);
		const host = box(0);
		await render(CountUp, { target: host, props: { value: 1234, locale: 'en' } });
		const el = numberIn(host);

		const seen = await watch(el, 300);
		expect(new Set(seen)).toEqual(new Set(['1,234']));
		expect(getComputedStyle(el).visibility).toBe('visible');
	});

	it('formats with the page locale', async () => {
		await emulateReducedMotion(true);
		const host = box(0);
		await render(CountUp, { target: host, props: { value: 12345, locale: 'pt-BR', suffix: '+' } });
		await expect.poll(() => numberIn(host).textContent).toBe('12.345+');

		const animated = box(100);
		await resetEmulation();
		await render(CountUp, { target: animated, props: { value: 1500, locale: 'pt-BR' } });
		await expect.poll(() => numberIn(animated).textContent, { timeout: 3000 }).toBe('1.500');
	});
});
