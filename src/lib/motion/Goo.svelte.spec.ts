import { page } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import Goo from './Goo.svelte';
import GooPortrait from './GooPortrait.svelte';
import { PORTRAIT_SRC, emulateReducedMotion, resetEmulation, sleep } from './testing.ts';

const portraitProps = { src: PORTRAIT_SRC, width: 200, height: 200, alt: 'Portrait of Micael' };

afterEach(async () => {
	vi.restoreAllMocks();
	await resetEmulation();
});

describe('reduced motion', () => {
	it('Goo schedules no requestAnimationFrame after mount under reduced motion', async () => {
		await emulateReducedMotion(true);
		const raf = vi.spyOn(window, 'requestAnimationFrame');
		await render(Goo, { followPointer: true });
		await sleep(600);
		expect(raf).not.toHaveBeenCalled();
	});

	it('GooPortrait schedules no requestAnimationFrame and is a 50% circle under reduced motion', async () => {
		await emulateReducedMotion(true);
		const raf = vi.spyOn(window, 'requestAnimationFrame');
		await render(GooPortrait, { ...portraitProps, fetchpriority: 'high' });
		const img = page.getByRole('img', { name: 'Portrait of Micael' });
		await expect.element(img).toBeVisible();
		await sleep(2500); // past the idle-callback timeout that would load the satellites
		expect(raf).not.toHaveBeenCalled();
		expect(getComputedStyle(img.element()).borderRadius).toBe('50%');
	});

	it('without reduced motion (control) Goo does run a rAF loop', async () => {
		const raf = vi.spyOn(window, 'requestAnimationFrame');
		await render(Goo);
		await expect.poll(() => raf.mock.calls.length).toBeGreaterThan(0);
	});

	it('without reduced motion (control) GooPortrait wobbles and runs its satellites', async () => {
		const raf = vi.spyOn(window, 'requestAnimationFrame');
		await render(GooPortrait, portraitProps);
		const img = page.getByRole('img', { name: 'Portrait of Micael' });
		await expect.poll(() => raf.mock.calls.length, { timeout: 4000 }).toBeGreaterThan(0);
		await expect
			.poll(() => getComputedStyle(img.element()).borderRadius, { timeout: 4000 })
			.not.toBe('50%');
	});
});

describe('GooPortrait image', () => {
	it('keeps its intrinsic size, loads eagerly and is fully visible at load', async () => {
		await render(GooPortrait, { ...portraitProps, fetchpriority: 'high' });
		const img = page.getByRole('img', { name: 'Portrait of Micael' });
		await expect.element(img).toBeVisible();
		await expect.element(img).toHaveAttribute('width', '200');
		await expect.element(img).toHaveAttribute('height', '200');
		await expect.element(img).toHaveAttribute('fetchpriority', 'high');
		await expect.element(img).toHaveAttribute('loading', 'eager');
		const el = img.element() as HTMLImageElement;
		const style = getComputedStyle(el);
		expect(style.opacity).toBe('1');
		expect(style.visibility).toBe('visible');
		const rect = el.getBoundingClientRect();
		expect(rect.width).toBe(200);
		expect(rect.height).toBe(200);
	});
});

describe('Goo bounds', () => {
	it('fills and clips to its positioned container', async () => {
		const host = document.createElement('div');
		host.style.cssText = 'position:relative;width:300px;height:180px';
		document.body.append(host);
		const { container } = await render(Goo, { target: host, props: {} });
		const field = container.querySelector('svg')!.parentElement!;
		const rect = field.getBoundingClientRect();
		expect(rect.width).toBe(300);
		expect(rect.height).toBe(180);
		expect(getComputedStyle(field).overflow).toBe('hidden');
		host.remove();
	});
});
