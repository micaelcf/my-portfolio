import { page } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { TestimonialVM } from '#lib/content/view-models.ts';
import { PORTRAIT_SRC, emulateReducedMotion, resetEmulation } from '#lib/motion/testing.ts';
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

/** A fixed-width box at the top-left corner to render the grid into. */
function box(width: number): HTMLElement {
	const host = document.createElement('div');
	host.style.cssText = `position:absolute;left:0;top:0;width:${width}px`;
	document.body.append(host);
	hosts.push(host);
	return host;
}

const tilesIn = (host: HTMLElement) => [
	...host.querySelectorAll<HTMLElement>('[data-testimonial]')
];
beforeEach(async () => {
	// The entrance animation offsets tiles below the fold; geometry is measured at rest.
	await emulateReducedMotion(true);
});

afterEach(async () => {
	for (const host of hosts.splice(0)) host.remove();
	await resetEmulation();
});

describe('Testimonials', () => {
	it('gives the longest quote the large tile and keeps the others in list order', async () => {
		const host = box(720);
		const items = [vm('Ana', 20), vm('Bruno', 60), vm('Carla', 30), vm('Davi', 60)];
		await render(Testimonials, { target: host, props: { items } });

		const tiles = tilesIn(host);
		expect(
			tiles.map((t) => t.querySelector('figcaption .font-medium')?.textContent?.trim())
		).toEqual(['Bruno', 'Ana', 'Carla', 'Davi']);
		expect(tiles.map((t) => t.dataset.size)).toEqual(['large', 'small', 'small', 'small']);
	});

	it('shows the author, title, relation and a named LinkedIn link per tile', async () => {
		const host = box(720);
		const withoutUrl = vm('Carla Souza', 10, { url: null });
		await render(Testimonials, {
			target: host,
			props: { items: [vm('Ana Lima', 20), withoutUrl] }
		});

		const link = page.getByRole('link', { name: 'Ana Lima on LinkedIn' });
		await expect.element(link).toHaveAttribute('href', 'https://www.linkedin.com/in/ana-lima');
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(page.getByText("Ana Lima's title")).toBeVisible();
		await expect.element(page.getByText('Worked with Micael at Ana Lima Corp')).toBeVisible();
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
		const [, second] = tilesIn(host);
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

		const notes = tilesIn(host).map(
			(tile) => tile.querySelector('[data-translated]')?.textContent?.trim() ?? null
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

	it.each([1, 2, 3, 4, 5, 6])(
		'%i tiles tile the wide grid without overlap or overflow, the large one wider than its neighbours',
		async (count) => {
			const host = box(720);
			const items = Array.from({ length: count }, (_, i) => vm(`Author ${i}`, 20 + i * 7));
			await render(Testimonials, { target: host, props: { items } });

			const frame = host.getBoundingClientRect();
			const rects = tilesIn(host).map((t) => t.getBoundingClientRect());
			for (const r of rects) {
				expect(r.left).toBeGreaterThanOrEqual(frame.left - 0.5);
				expect(r.right).toBeLessThanOrEqual(frame.right + 0.5);
			}
			for (let a = 0; a < rects.length; a++) {
				for (let b = a + 1; b < rects.length; b++) {
					const overlapX =
						Math.min(rects[a].right, rects[b].right) - Math.max(rects[a].left, rects[b].left);
					const overlapY =
						Math.min(rects[a].bottom, rects[b].bottom) - Math.max(rects[a].top, rects[b].top);
					expect(overlapX > 0.5 && overlapY > 0.5, `tiles ${a} and ${b} overlap`).toBe(false);
				}
			}
			// Every row is full: the last tile closes the grid at its right edge.
			expect(rects.at(-1)?.right).toBeCloseTo(frame.right, 0);
			const [large, ...rest] = rects;
			// Alone it spans the row; otherwise it is wider than the tile beside it.
			expect(Math.abs(large.width - frame.width) < 1).toBe(count === 1);
			expect(count === 1 || large.width > rest[0].width).toBe(true);
			// From 3 tiles on, it stands beside the next two and spans both of their rows.
			expect(
				count < 3 || (rest[0].left > large.right && Math.abs(rest[1].bottom - large.bottom) < 1)
			).toBe(true);
		}
	);

	it('collapses to one column in a narrow container', async () => {
		const host = box(340);
		const items = Array.from({ length: 4 }, (_, i) => vm(`Author ${i}`, 20 + i * 7));
		await render(Testimonials, { target: host, props: { items } });

		const rects = tilesIn(host).map((t) => t.getBoundingClientRect());
		for (const r of rects) {
			expect(r.left).toBeCloseTo(rects[0].left, 0);
			expect(r.width).toBeCloseTo(340, 0);
		}
		for (let i = 1; i < rects.length; i++)
			expect(rects[i].top).toBeGreaterThan(rects[i - 1].bottom);
	});

	it('renders nothing for an empty list', async () => {
		const host = box(720);
		await render(Testimonials, { target: host, props: { items: [] } });
		expect(tilesIn(host)).toEqual([]);
	});
});
