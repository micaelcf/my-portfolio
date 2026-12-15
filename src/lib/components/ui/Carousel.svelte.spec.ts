import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emulateReducedMotion, resetEmulation, sleep } from '#lib/motion/testing.ts';
import Carousel from './Carousel.svelte';
import type { CarouselItem } from './carousel.ts';

const hosts: HTMLElement[] = [];

/** A fixed-width box away from the corner, so moving the mouse "away" really leaves it. */
function box(width: number): HTMLElement {
	const host = document.createElement('div');
	host.style.cssText = `position:absolute;left:40px;top:40px;width:${width}px`;
	document.body.append(host);
	hosts.push(host);
	return host;
}

const cards = (count: number, words = 4): CarouselItem[] =>
	Array.from({ length: count }, (_, i) => ({
		id: i,
		title: `Card ${i + 1}`,
		description: Array.from({ length: words }, (_, w) => `word${w}`).join(' ')
	}));

const slidesIn = (host: HTMLElement) => [
	...host.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]')
];
const currentIn = (host: HTMLElement) => slidesIn(host).findIndex((s) => s.dataset.current);

/** The transform of `slide` on each of the next `frames` animation frames. */
async function transformsOver(slide: HTMLElement, frames: number): Promise<string[]> {
	const seen: string[] = [];
	for (let i = 0; i < frames; i++) {
		const { promise, resolve } = Promise.withResolvers<void>();
		requestAnimationFrame(() => resolve());
		await promise;
		seen.push(slide.style.transform);
	}
	return seen;
}

afterEach(async () => {
	for (const host of hosts.splice(0)) host.remove();
	await resetEmulation();
});

describe('Carousel', () => {
	it('is a labelled carousel region of labelled slides, the first one current', async () => {
		const host = box(320);
		await render(Carousel, { target: host, props: { items: cards(3) } });

		await expect
			.element(page.getByRole('region', { name: 'Carousel' }))
			.toHaveAttribute('aria-roledescription', 'carousel');
		expect(slidesIn(host).map((s) => s.getAttribute('aria-label'))).toEqual([
			'1 of 3',
			'2 of 3',
			'3 of 3'
		]);
		expect(currentIn(host)).toBe(0);
	});

	it('moves with the Next/Previous arrows, reports the index and stops at the ends without loop', async () => {
		const host = box(320);
		const onChange = vi.fn<(index: number) => void>();
		await render(Carousel, { target: host, props: { items: cards(3), arrows: true, onChange } });
		const next = page.getByRole('button', { name: 'Next slide' });
		const previous = page.getByRole('button', { name: 'Previous slide' });

		await expect.element(previous).toBeDisabled();
		await next.click();
		await expect.poll(() => currentIn(host)).toBe(1);
		expect(onChange).toHaveBeenLastCalledWith(1);
		await next.click();
		await expect.poll(() => currentIn(host)).toBe(2);
		await expect.element(next).toBeDisabled();
		await previous.click();
		await expect.poll(() => currentIn(host)).toBe(1);
		expect(onChange.mock.calls.map(([index]) => index)).toEqual([1, 2, 1]);
	});

	it('wraps from the last slide to the first (and back) with loop', async () => {
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), arrows: true, loop: true, initialIndex: 2 }
		});
		expect(currentIn(host)).toBe(2);

		await page.getByRole('button', { name: 'Next slide' }).click();
		await expect.poll(() => currentIn(host)).toBe(0);
		await page.getByRole('button', { name: 'Previous slide' }).click();
		await expect.poll(() => currentIn(host)).toBe(2);
	});

	it('moves with ArrowRight/ArrowLeft and jumps with Home/End on the focused region', async () => {
		const host = box(320);
		await render(Carousel, { target: host, props: { items: cards(4) } });
		page.getByRole('region', { name: 'Carousel' }).element().focus();

		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => currentIn(host)).toBe(1);
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => currentIn(host)).toBe(2);
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => currentIn(host)).toBe(1);
		await userEvent.keyboard('{End}');
		await expect.poll(() => currentIn(host)).toBe(3);
		await userEvent.keyboard('{Home}');
		await expect.poll(() => currentIn(host)).toBe(0);
	});

	it.each(['bars', 'dots'] as const)('a %s button goes to its slide', async (indicator) => {
		const host = box(320);
		await render(Carousel, { target: host, props: { items: cards(4), indicator } });

		const third = page.getByRole('button', { name: 'Go to slide 3' });
		await third.click();
		await expect.poll(() => currentIn(host)).toBe(2);
		await expect.element(third).toHaveAttribute('aria-current', 'true');
		await expect
			.element(page.getByRole('button', { name: 'Go to slide 1' }))
			.not.toHaveAttribute('aria-current');
	});

	it('autoplay advances once autoplayDelay has elapsed', async () => {
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), autoplay: true, autoplayDelay: 900, effect: 'slide' }
		});
		const start = performance.now();

		await sleep(500);
		expect(currentIn(host)).toBe(0);
		await expect.poll(() => currentIn(host), { timeout: 3000 }).toBe(1);
		expect(performance.now() - start).toBeGreaterThanOrEqual(850);
	});

	it('autoplay waits while hovered with pauseOnHover and resumes when the pointer leaves', async () => {
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), autoplay: true, autoplayDelay: 600, pauseOnHover: true }
		});
		const region = page.getByRole('region', { name: 'Carousel' });

		await userEvent.hover(region);
		await sleep(1500);
		expect(currentIn(host)).toBe(0);
		await userEvent.unhover(region);
		await expect.poll(() => currentIn(host), { timeout: 3000 }).toBe(1);
	});

	it('autoplay stays paused with the pause control until it is played again (WCAG 2.2.2)', async () => {
		// Park the pointer outside the box: hover pauses on its own and resumes when it leaves.
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), autoplay: true, autoplayDelay: 600, pauseOnHover: true }
		});
		const live = () => host.querySelector('[aria-live]')?.getAttribute('aria-live');

		expect(live()).toBe('off');
		await page.getByRole('button', { name: 'Pause autoplay' }).click();
		const play = page.getByRole('button', { name: 'Play autoplay' });
		await expect.element(play).toBeInTheDocument();
		const held = currentIn(host);
		// Leaving the carousel (hover, focus) must not resume a paused autoplay.
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		await sleep(1500);
		expect(currentIn(host)).toBe(held);
		// Stopped, slide changes are announced again.
		expect(live()).toBe('polite');

		await play.click();
		await expect.element(page.getByRole('button', { name: 'Pause autoplay' })).toBeInTheDocument();
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		await expect.poll(() => currentIn(host), { timeout: 3000 }).toBe((held + 1) % 3);
	});

	it('has no pause control without autoplay', async () => {
		const host = box(320);
		await render(Carousel, { target: host, props: { items: cards(3), arrows: true } });
		await expect.element(page.getByRole('button', { name: 'Next slide' })).toBeInTheDocument();
		expect(host.querySelector('[data-autoplay-toggle]')).toBeNull();
	});

	it('fit makes every card as tall as the longest content in a narrow box; the default ratio clips it', async () => {
		const host = box(320);
		const items = [6, 120, 30].map((words, id) => ({ ...cards(1, words)[0], id }));
		await render(Carousel, { target: host, props: { items, fit: true, effect: 'slide' } });

		const fitted = [...host.querySelectorAll<HTMLElement>('.carousel-card')];
		for (const card of fitted) expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
		expect(new Set(fitted.map((card) => card.getBoundingClientRect().height)).size).toBe(1);

		const other = box(320);
		await render(Carousel, { target: other, props: { items, effect: 'slide' } });
		const clipped = other.querySelectorAll<HTMLElement>('.carousel-card')[1];
		expect(clipped.scrollHeight).toBeGreaterThan(clipped.clientHeight);
	});

	it('under reduced motion lands on the target on the next frame, with no in-between poses', async () => {
		await emulateReducedMotion(true);
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), arrows: true, effect: 'slide' }
		});

		await page.getByRole('button', { name: 'Next slide' }).click();
		const seen = await transformsOver(slidesIn(host)[1], 12);
		expect(new Set(seen)).toEqual(new Set(['translate3d(0px, 0px, 0px)']));
	});

	it('without reduced motion the spring passes through in-between poses', async () => {
		const host = box(320);
		await render(Carousel, {
			target: host,
			props: { items: cards(3), arrows: true, effect: 'slide' }
		});

		await page.getByRole('button', { name: 'Next slide' }).click();
		const seen = await transformsOver(slidesIn(host)[1], 12);
		expect(new Set(seen).size).toBeGreaterThan(3);
	});
});
