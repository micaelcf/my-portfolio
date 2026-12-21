import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { TestimonialVM } from '#lib/content/view-models.ts';
import { PORTRAIT_SRC, emulateReducedMotion, resetEmulation, sleep } from '#lib/motion/testing.ts';
import Testimonials from './Testimonials.svelte';

function vm(author: string, words: number, over: Partial<TestimonialVM> = {}): TestimonialVM {
	return {
		author,
		title: `${author}'s title`,
		url: `https://www.linkedin.com/in/${author.toLowerCase().replace(/\s+/g, '-')}`,
		relation: `Worked with Micael at ${author} Corp`,
		quote: [Array.from({ length: words }, (_, i) => `word${i}`).join(' ')],
		translatedFrom: null,
		avatar: null,
		...over
	};
}

const hosts: HTMLElement[] = [];

/** A fixed-width box to render the section into. */
function box(width: number): HTMLElement {
	const host = document.createElement('div');
	host.style.cssText = `position:absolute;left:40px;top:40px;width:${width}px`;
	document.body.append(host);
	hosts.push(host);
	return host;
}

const cardsIn = (host: HTMLElement) => [
	...host.querySelectorAll<HTMLElement>('[data-testimonial]')
];
const slidesIn = (host: HTMLElement) => [
	...host.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]')
];
const currentIn = (host: HTMLElement) => slidesIn(host).findIndex((s) => s.dataset.current);

beforeEach(async () => {
	// The entrance animation offsets the section below the fold; geometry is measured at rest.
	await emulateReducedMotion(true);
});

afterEach(async () => {
	for (const host of hosts.splice(0)) host.remove();
	await resetEmulation();
});

describe('Testimonials', () => {
	it('renders every testimonial, in list order, as a slide of the carousel', async () => {
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 20), vm('Bruno', 60), vm('Carla', 30)] }
		});

		await expect.element(page.getByRole('region', { name: 'What people say' })).toBeInTheDocument();
		expect(
			cardsIn(host).map((card) => card.querySelector('figcaption .font-medium')?.textContent)
		).toEqual(['Ana', 'Bruno', 'Carla']);
		expect(slidesIn(host).map((s) => s.getAttribute('aria-label'))).toEqual([
			'1 of 3',
			'2 of 3',
			'3 of 3'
		]);
		expect(currentIn(host)).toBe(0);
	});

	it('shows the author, title, relation and a named LinkedIn link per card', async () => {
		const host = box(720);
		const withoutUrl = vm('Carla Souza', 10, { url: null });
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana Lima', 20), withoutUrl] }
		});

		const link = page.getByRole('link', { name: 'Ana Lima on LinkedIn' });
		await expect.element(link).toHaveAttribute('href', 'https://www.linkedin.com/in/ana-lima');
		await expect.element(link).toHaveAttribute('target', '_blank');
		const [first, second] = cardsIn(host);
		expect(first.textContent).toContain("Ana Lima's title");
		expect(first.textContent).toContain('Worked with Micael at Ana Lima Corp');
		expect(second.textContent).toContain("Carla Souza's title");
		expect(second.textContent).toContain('Worked with Micael at Carla Souza Corp');
		expect(host.querySelectorAll('a')).toHaveLength(1);
	});

	it('shows the avatar when there is one, otherwise a decorative initials monogram', async () => {
		const host = box(720);
		const avatar = {
			srcset: { avif: '', webp: '' },
			fallback: PORTRAIT_SRC,
			width: 200,
			height: 200,
			alt: 'Portrait of Ana Lima'
		};
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana Lima', 20, { avatar }), vm('carla de souza', 10)] }
		});

		await expect.element(page.getByRole('img', { name: 'Portrait of Ana Lima' })).toBeVisible();
		const [, second] = cardsIn(host);
		const monogram = second.querySelector('figcaption > [aria-hidden="true"]');
		expect(monogram?.textContent?.trim()).toBe('CD');
		expect(second.querySelector('img')).toBeNull();
	});

	it('marks translated quotes with their original language only', async () => {
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: {
				items: [
					vm('Ana', 30, { translatedFrom: 'pt-BR' }),
					vm('Bruno', 20, { translatedFrom: 'en' }),
					vm('Carla', 10)
				]
			}
		});

		const notes = cardsIn(host).map(
			(card) => card.querySelector('[data-translated]')?.textContent?.trim() ?? null
		);
		expect(notes).toEqual(['Translated from Portuguese', 'Translated from English', null]);
	});

	it('renders every paragraph of a quote', async () => {
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 0, { quote: ['First paragraph.', 'Second paragraph.'] })] }
		});
		const paragraphs = host.querySelectorAll('blockquote p');
		expect([...paragraphs].map((p) => p.textContent)).toEqual([
			'First paragraph.',
			'Second paragraph.'
		]);
	});

	it('steps with the labelled arrows and wraps from the last card to the first', async () => {
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 20), vm('Bruno', 20), vm('Carla', 20)] }
		});
		const next = page.getByRole('button', { name: 'Next slide' });

		await next.click();
		await expect.poll(() => currentIn(host)).toBe(1);
		await next.click();
		await expect.poll(() => currentIn(host)).toBe(2);
		await next.click();
		await expect.poll(() => currentIn(host)).toBe(0);
		await page.getByRole('button', { name: 'Previous slide' }).click();
		await expect.poll(() => currentIn(host)).toBe(2);
	});

	it('has one timer bar per card that fills while the current card is shown, and jumps on click', async () => {
		// Park the pointer outside the box: autoplay pauses while it hovers the carousel.
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 20), vm('Bruno', 20), vm('Carla', 20)] }
		});
		const fills = [...host.querySelectorAll<HTMLElement>('.carousel-bar-fill')];
		expect(fills).toHaveLength(3);

		await sleep(800);
		const progress = Number(/scaleX\(([\d.]+)\)/.exec(fills[0].style.transform)?.[1]);
		expect(progress).toBeGreaterThan(0);
		expect(progress).toBeLessThan(0.5);
		expect(currentIn(host)).toBe(0);

		await page.getByRole('button', { name: 'Go to slide 3' }).click();
		await expect.poll(() => currentIn(host)).toBe(2);
	});

	it('autoplays by default and a Pause control stops the timer until Play (WCAG 2.2.2)', async () => {
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 20), vm('Bruno', 20)] }
		});
		const [fill] = host.querySelectorAll<HTMLElement>('.carousel-bar-fill');
		const progress = () => Number(/scaleX\(([\d.]+)\)/.exec(fill.style.transform)?.[1]);

		await expect.poll(progress).toBeGreaterThan(0);
		await page.getByRole('button', { name: 'Pause autoplay' }).click();
		// Leaving the carousel would resume a hover pause; the Pause control must hold.
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		const held = progress();
		await sleep(600);
		expect(progress()).toBe(held);

		await page.getByRole('button', { name: 'Play autoplay' }).click();
		await userEvent.hover(page.elementLocator(document.body), { position: { x: 1, y: 1 } });
		await expect.poll(progress).toBeGreaterThan(held);
	});

	it('shows the neighbours scaled down beside the current card on a wide column', async () => {
		const host = box(720);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 20), vm('Bruno', 20), vm('Carla', 20)] }
		});

		// The carousel measures its column once mounted.
		await expect.poll(() => slidesIn(host)[0].getBoundingClientRect().width).toBeGreaterThan(400);
		const [current, next, previous] = slidesIn(host).map((s) => s.getBoundingClientRect());
		const [, nextSlide] = slidesIn(host);
		expect(getComputedStyle(nextSlide).visibility).toBe('visible');
		expect(next.left).toBeGreaterThan(current.right);
		expect(previous.right).toBeLessThan(current.left);
		expect(next.height).toBeLessThan(current.height);
		expect(next.left).toBeLessThan(host.getBoundingClientRect().right);
	});

	it('fits a long quote in a narrow (320px) column: no card clips its content', async () => {
		const host = box(320);
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana', 15), vm('Bruno', 220), vm('Carla', 40)] }
		});

		await expect
			.poll(() => slidesIn(host)[0].getBoundingClientRect().width)
			.toBeGreaterThanOrEqual(280);
		for (const figure of cardsIn(host)) {
			const card = figure.parentElement;
			expect(card).not.toBeNull();
			expect(figure.scrollHeight).toBeLessThanOrEqual(figure.clientHeight);
			expect(card?.scrollHeight).toBeLessThanOrEqual(card?.clientHeight ?? 0);
		}
	});

	it('renders nothing for an empty list', async () => {
		const host = box(720);
		await render(Testimonials, { target: host, props: { items: [] } });
		expect(host.querySelector('[aria-roledescription="carousel"]')).toBeNull();
		expect(cardsIn(host)).toEqual([]);
	});
});
