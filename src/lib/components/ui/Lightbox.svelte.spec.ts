import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { PORTRAIT_SRC } from '#lib/motion/testing.ts';
import Lightbox from './Lightbox.svelte';
import type { LightboxImage } from './lightbox.ts';

const image = (alt: string): LightboxImage => ({
	src: PORTRAIT_SRC,
	avif: null,
	webp: null,
	width: 1600,
	height: 1000,
	alt,
	placeholder: PORTRAIT_SRC
});

const images = [image('First diagram'), image('Second diagram'), image('Third diagram')];
const shownWidth = () =>
	Math.round(document.querySelector('dialog img')?.getBoundingClientRect().width ?? 0);

afterEach(() => {
	document.documentElement.style.overflow = '';
});

describe('Lightbox', () => {
	it('opens as a modal dialog named by the alt, locks the page scroll, and Escape closes it', async () => {
		const onclose = vi.fn<(index: number) => void>();
		await render(Lightbox, { images, index: 1, onclose });

		const dialog = page.getByRole('dialog', { name: 'Second diagram' });
		await expect.element(dialog).toBeVisible();
		await expect.element(dialog).toHaveAttribute('aria-modal', 'true');
		await expect.element(page.getByRole('button', { name: 'Close' })).toHaveFocus();
		expect(document.documentElement.style.overflow).toBe('hidden');

		await userEvent.keyboard('{Escape}');
		await expect.poll(() => onclose.mock.calls).toEqual([[1]]);
		expect(document.querySelector('dialog')?.open).toBe(false);
	});

	it('pages with the buttons and the arrow keys, wrapping at both ends', async () => {
		await render(Lightbox, { images, onclose: () => {} });
		const dialog = page.getByRole('dialog');

		await page.getByRole('button', { name: 'Previous image' }).click();
		await expect.element(dialog).toHaveAccessibleName('Third diagram');
		await expect.element(page.getByText('3 / 3')).toBeVisible();
		await page.getByRole('button', { name: 'Next image' }).click();
		await expect.element(dialog).toHaveAccessibleName('First diagram');
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(dialog).toHaveAccessibleName('Second diagram');
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(dialog).toHaveAccessibleName('First diagram');
	});

	it('a click on the image zooms to its natural size and back; a click off it closes', async () => {
		const onclose = vi.fn<(index: number) => void>();
		await render(Lightbox, { images, onclose });
		const fitted = shownWidth();
		expect(fitted).toBeLessThan(1600);

		await page.getByRole('img', { name: 'First diagram' }).click();
		await expect.poll(shownWidth).toBe(1600);
		await expect.element(page.getByRole('button', { name: 'Zoom out' })).toBeVisible();
		// Zoomed, the arrow keys pan instead of paging.
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('dialog')).toHaveAccessibleName('First diagram');

		// The zoomed image fills the screen: a click in the middle lands on it.
		await page.getByRole('dialog').click();
		await expect.poll(shownWidth).toBe(fitted);

		await page.getByRole('dialog').click({ position: { x: 4, y: 4 } });
		await expect.poll(() => onclose.mock.calls).toEqual([[0]]);
	});

	it('zooms with the wheel around the pointer, never below the fitted size', async () => {
		await render(Lightbox, { images, onclose: () => {} });
		const fitted = shownWidth();
		const img = document.querySelector('dialog img');
		if (!img) throw new Error('no image');
		const { left, top, width, height } = img.getBoundingClientRect();
		const at = { clientX: left + width / 2, clientY: top + height / 2, bubbles: true };

		img.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY: -300, cancelable: true }));
		await expect.poll(shownWidth).toBeGreaterThan(fitted);
		img.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY: 3000, cancelable: true }));
		await expect.poll(shownWidth).toBe(fitted);
	});
});
