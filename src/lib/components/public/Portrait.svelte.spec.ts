import { page } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { ResolvedMedia } from '#lib/content/view-models.ts';
import { CALM_PATH, REST_PATH } from '#lib/motion/blob.ts';
import { PORTRAIT_SRC, emulateReducedMotion, resetEmulation, sleep } from '#lib/motion/testing.ts';
import Portrait from './Portrait.svelte';

const media: ResolvedMedia = {
	srcset: { avif: '', webp: '' },
	fallback: PORTRAIT_SRC,
	width: 200,
	height: 200
};
const props = { portrait: media, name: 'Micael', sizes: '200px' };

const hosts: HTMLElement[] = [];

/** A fixed 200×200 box at (left, top) to render a portrait into. */
function box(left: number, top: number): HTMLElement {
	const host = document.createElement('div');
	host.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:200px;height:200px`;
	document.body.append(host);
	hosts.push(host);
	return host;
}

const blobOf = (host: HTMLElement) => host.querySelector<HTMLElement>('.living-blob')!;
const shapeOf = (host: HTMLElement) => host.querySelector('clipPath path')!.getAttribute('d');

/** Captures requestAnimationFrame so frames run only on `run`, at chosen timestamps. */
function fakeFrames() {
	const queue = new Map<number, FrameRequestCallback>();
	let id = 0;
	let now = 1000;
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
		queue.set(++id, callback);
		return id;
	});
	vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((handle) => {
		queue.delete(handle);
	});
	return {
		pending: () => queue.size,
		run(frames: number) {
			for (let f = 0; f < frames; f++) {
				now += 16;
				const callbacks = [...queue.values()];
				queue.clear();
				for (const callback of callbacks) callback(now);
			}
		}
	};
}

const pointerMove = (clientX: number, clientY: number) =>
	window.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse' }));

afterEach(async () => {
	vi.restoreAllMocks();
	for (const host of hosts.splice(0)) host.remove();
	await resetEmulation();
});

describe('Portrait image', () => {
	it('renders the LCP img clipped to the blob, at full opacity, with its loading hints', async () => {
		const host = box(0, 0);
		await render(Portrait, { target: host, props });
		const img = page.getByRole('img', { name: 'Portrait of Micael' });
		await expect.element(img).toBeVisible();
		await expect.element(img).toHaveAttribute('width', '200');
		await expect.element(img).toHaveAttribute('height', '200');
		await expect.element(img).toHaveAttribute('fetchpriority', 'high');
		await expect.element(img).toHaveAttribute('loading', 'eager');
		const style = getComputedStyle(img.element());
		expect(style.opacity).toBe('1');
		const clipId = /^url\("#(.+)"\)$/.exec(style.clipPath)?.[1];
		expect(clipId).toBeTruthy();
		const clip = document.getElementById(clipId!);
		expect(clip?.tagName).toBe('clipPath');
		expect(clip?.getAttribute('clipPathUnits')).toBe('objectBoundingBox');
		expect(shapeOf(host)).toBe(REST_PATH);
		expect(REST_PATH).toMatch(/^M[\d.]+ [\d.]+(C[\d. ]+)+Z$/);
	});

	it('falls back to a monogram on the blob backdrop without an avatar', async () => {
		await render(Portrait, { target: box(0, 0), props: { ...props, portrait: null } });
		await expect.element(page.getByRole('img', { name: 'Portrait of Micael' })).toBeVisible();
		await expect.element(page.getByText('M', { exact: true })).toBeInTheDocument();
	});
});

describe('reduced motion', () => {
	it('renders the static blob and never schedules a frame', async () => {
		await emulateReducedMotion(true);
		const raf = vi.spyOn(window, 'requestAnimationFrame');
		const host = box(0, 0);
		await render(Portrait, { target: host, props });
		await sleep(2500); // past the idle timeout that would load the physics
		pointerMove(4, 100);
		expect(raf).not.toHaveBeenCalled();
		expect(shapeOf(host)).toBe(REST_PATH);
		expect(blobOf(host).dataset.blob).toBeUndefined();
	});

	it('shows the calm circle while settled', async () => {
		await emulateReducedMotion(true);
		const host = box(0, 0);
		await render(Portrait, { target: host, props: { ...props, settled: true } });
		expect(shapeOf(host)).toBe(CALM_PATH);
	});
});

describe('living blob', () => {
	it('a near pointer reshapes the blob; a far one leaves it breathing as usual', async () => {
		const frames = fakeFrames();
		const near = box(0, 0);
		const far = box(220, 0);
		await render(Portrait, { target: near, props });
		await render(Portrait, { target: far, props });
		await expect.poll(() => blobOf(near).dataset.blob && blobOf(far).dataset.blob).toBe('live');
		await expect.poll(frames.pending).toBe(2);

		frames.run(10);
		expect(shapeOf(near)).toBe(shapeOf(far)); // same clock, no pointer: same breathing
		pointerMove(4, 100); // just inside the left edge of `near`, ~1.8 boxes from `far`
		frames.run(40);
		expect(shapeOf(near)).not.toBe(shapeOf(far));
		const left = (host: HTMLElement) =>
			host.querySelector<SVGPathElement>('path.backdrop')!.getBBox().x;
		expect(left(near)).toBeLessThan(left(far) - 0.01); // bulged toward the pointer
	});

	it('the docked copy is the calm circle, decorative and lazy, and never starts the physics', async () => {
		const frames = fakeFrames();
		const host = box(0, 0);
		await render(Portrait, { target: host, props: { ...props, docked: true } });
		const img = host.querySelector('img')!;
		expect(img.getAttribute('alt')).toBe('');
		expect(img.getAttribute('loading')).toBe('lazy');
		expect(shapeOf(host)).toBe(CALM_PATH);
		await sleep(400); // past the idle hand-off the live blob waits for
		expect(blobOf(host).dataset.blob).toBeUndefined();
		expect(frames.pending()).toBe(0);
	});

	it('settled eases into the circle, sleeps, and ignores the pointer', async () => {
		const frames = fakeFrames();
		const host = box(0, 0);
		const { rerender } = await render(Portrait, { target: host, props });
		await expect.poll(() => blobOf(host).dataset.blob).toBe('live');
		await expect.poll(frames.pending).toBe(1);
		frames.run(10);
		expect(shapeOf(host)).not.toBe(CALM_PATH);

		await rerender({ ...props, settled: true }); // docked while alive
		frames.run(240);
		expect(shapeOf(host)).toBe(CALM_PATH);
		expect(frames.pending()).toBe(0);
		pointerMove(4, 100);
		host.querySelector('img')!.dispatchEvent(
			new PointerEvent('pointerdown', {
				clientX: 4,
				clientY: 100,
				pointerType: 'mouse',
				bubbles: true
			})
		);
		expect(frames.pending()).toBe(0);
		expect(shapeOf(host)).toBe(CALM_PATH);
	});
});
