import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import LetterSpring from './LetterSpring.svelte';
import { emulateCoarsePointer, resetEmulation, sleep } from './testing.ts';

const TEXT = "Hi, I'm Micael.";

afterEach(resetEmulation);

function letterSpans(wrapper: Element): HTMLElement[] {
	return Array.from(wrapper.querySelectorAll<HTMLElement>('span')).filter(
		(span) => span.children.length === 0
	);
}

describe('LetterSpring', () => {
	it('labels the wrapper with the text and hides each letter from assistive tech', async () => {
		await render(LetterSpring, { text: TEXT });
		const heading = page.getByRole('heading', { level: 1, name: TEXT });
		await expect.element(heading).toBeInTheDocument();
		const wrapper = heading.element();
		expect(wrapper.getAttribute('aria-label')).toBe(TEXT);

		const letters = letterSpans(wrapper);
		expect(letters.map((letter) => letter.textContent).join('')).toBe(TEXT.replaceAll(' ', ''));
		for (const letter of letters) {
			expect(letter.getAttribute('aria-hidden')).toBe('true');
			expect(letter.style.opacity).toBe('');
		}
		await expect.element(heading).toHaveTextContent(TEXT);
	});

	it('under (pointer: fine) pointer moves near the letters apply a transform (control)', async () => {
		await render(LetterSpring, { text: TEXT });
		const wrapper = page.getByRole('heading', { name: TEXT }).element();
		await userEvent.hover(page.elementLocator(letterSpans(wrapper)[8]));
		await expect
			.poll(() => letterSpans(wrapper).some((letter) => letter.style.transform !== ''))
			.toBe(true);
		for (const letter of letterSpans(wrapper)) expect(letter.style.opacity).toBe('');
	});

	it('shoves the letter under the pointer by over half its font size, and springs it home', async () => {
		await render(LetterSpring, { text: TEXT });
		const wrapper = page.getByRole('heading', { name: TEXT }).element();
		const letter = letterSpans(wrapper)[8];
		const fontSize = Number.parseFloat(getComputedStyle(wrapper).fontSize);
		const shove = () => {
			const { m41, m42 } = new DOMMatrix(getComputedStyle(letter).transform);
			return Math.hypot(m41, m42);
		};
		const rect = letter.getBoundingClientRect();
		// Just left of the letter's centre: it flies right, well clear of a blob cursor's head.
		await userEvent.hover(page.elementLocator(letter), {
			position: { x: rect.width / 2 - 3, y: rect.height / 2 }
		});
		await expect.poll(shove).toBeGreaterThan(fontSize * 0.5);
		// The pointer leaves the window.
		document.dispatchEvent(new PointerEvent('pointerout', { pointerType: 'mouse' }));
		await expect.poll(() => letter.style.transform, { timeout: 4000 }).toBe('');
	});

	// A locale switch re-wraps the text around the letters (the hero's "Olá, eu sou" pushes the
	// name onto its own line) without a resize or a scroll: the letters must answer the pointer
	// where they are now, not where they were.
	it('answers the pointer where the letters are after the layout moved them', async () => {
		const { container } = await render(LetterSpring, { text: TEXT });
		const wrapper = page.getByRole('heading', { name: TEXT }).element();
		const letter = letterSpans(wrapper)[8];
		const fontSize = Number.parseFloat(getComputedStyle(wrapper).fontSize);
		const shove = () => {
			const { m41, m42 } = new DOMMatrix(getComputedStyle(letter).transform);
			return Math.hypot(m41, m42);
		};
		const nudge = async () => {
			const rect = letter.getBoundingClientRect();
			await userEvent.hover(page.elementLocator(letter), {
				position: { x: rect.width / 2 - 3, y: rect.height / 2 }
			});
		};
		await nudge();
		await expect.poll(shove).toBeGreaterThan(fontSize * 0.5);
		document.dispatchEvent(new PointerEvent('pointerout', { pointerType: 'mouse' }));
		await expect.poll(() => letter.style.transform, { timeout: 4000 }).toBe('');

		container.style.paddingTop = `${fontSize * 3}px`;
		await nudge();
		await expect.poll(shove).toBeGreaterThan(fontSize * 0.5);
	});

	it('under (pointer: coarse) pointer moves apply no transform', async () => {
		await emulateCoarsePointer(true);
		await render(LetterSpring, { text: TEXT });
		const wrapper = page.getByRole('heading', { name: TEXT }).element();
		const letters = letterSpans(wrapper);
		for (const index of [0, 4, 8, 12]) {
			await userEvent.hover(page.elementLocator(letters[index]));
		}
		await sleep(150);
		for (const letter of letters) {
			expect(letter.style.transform).toBe('');
			expect(getComputedStyle(letter).transform).toBe('none');
		}
	});
});
