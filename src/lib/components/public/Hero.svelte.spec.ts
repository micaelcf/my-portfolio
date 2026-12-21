import { afterEach, describe, expect, it } from 'vite-plus/test';
import { cleanup, render } from 'vitest-browser-svelte';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { toHomeVM } from '#lib/content/view-models.ts';
import Hero from './Hero.svelte';
// The real layout (fonts sizes, Tailwind utilities): wrapping is what this spec is about.
import '../../../routes/layout.css';

function vmNamed(name: string) {
	return toHomeVM(
		{
			profile: { ...fixtureDoc('profile'), name, avatar: null },
			experiences: [],
			featured: [],
			skills: [],
			testimonials: [],
			resumeLocales: [],
			publishedProjectCount: 0
		},
		'en',
		() => null
	);
}

/** A phone-width host (375 px), as the hero lays out on a small phone. */
function phone() {
	const host = document.createElement('div');
	host.style.width = '375px';
	document.body.append(host);
	return host;
}

afterEach(() => {
	cleanup();
	document.body.replaceChildren();
});

/** The full stop ending the name, and the name's first and last letters, as rendered boxes. */
function periodAndLetters(h1: HTMLElement) {
	const name = h1.querySelector<HTMLElement>('[data-hero-name]')!;
	expect(name.textContent?.trim().endsWith('.')).toBe(true);
	const walker = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
	let period: Text | null = null;
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		if (node.data.includes('.')) period = node;
	}
	const range = document.createRange();
	range.setStart(period!, period!.data.lastIndexOf('.'));
	range.setEnd(period!, period!.data.lastIndexOf('.') + 1);
	const letters = [...name.querySelectorAll<HTMLElement>('.letter')].filter(
		(letter) => letter.textContent !== '.'
	);
	return {
		period: range.getBoundingClientRect(),
		first: letters[0].getBoundingClientRect(),
		last: letters.at(-1)!.getBoundingClientRect()
	};
}

describe('Hero greeting', () => {
	it('once mounted, the h1 is named by the greeting and its letters are hidden from assistive tech', async () => {
		const { container } = await render(Hero, {
			target: phone(),
			props: { vm: vmNamed('Micael Lima'), locale: 'en' }
		});
		const h1 = container.querySelector('h1')!;
		await expect
			.poll(() => [...h1.querySelectorAll('.letter')].filter((l) => l.textContent !== '.').length)
			.toBe(10);
		expect(h1.getAttribute('aria-label')).toBe("Hi, I'm Micael Lima.");
		expect(h1.querySelector('.letter')!.closest('[aria-hidden="true"]')).not.toBeNull();
		// Letters, not a second copy: the text reads the greeting once.
		expect(h1.textContent?.replace(/\s+/g, ' ').trim()).toBe("Hi, I'm Micael Lima.");
	});

	it('at 375 px the full stop never wraps alone, and a long name still wraps between words', async () => {
		const wrapped: boolean[] = [];
		for (const name of ['Micael Lima', 'Maximiliano Bartholomew Fernandes de Albuquerque']) {
			const { container } = await render(Hero, {
				target: phone(),
				props: { vm: vmNamed(name), locale: 'en' }
			});
			const h1 = container.querySelector('h1')!;
			await expect.poll(() => h1.querySelectorAll('.letter').length).toBeGreaterThan(0);
			expect(Number.parseFloat(getComputedStyle(h1).fontSize)).toBeGreaterThan(40);
			const { period, first, last } = periodAndLetters(h1);
			// The full stop sits on the last letter's line, right after it.
			expect(Math.abs(period.top - last.top)).toBeLessThan(last.height / 2);
			expect(period.left).toBeGreaterThanOrEqual(last.right - 1);
			expect(h1.scrollWidth).toBeLessThanOrEqual(h1.clientWidth + 1);
			wrapped.push(last.top > first.bottom - 1);
			cleanup();
		}
		// The long name wraps between its words instead of overflowing.
		expect(wrapped[1]).toBe(true);
	});
});
