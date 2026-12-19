import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { page, userEvent } from 'vite-plus/test/browser';
import { render } from 'vitest-browser-svelte';
import SiteBlobCursor from './SiteBlobCursor.svelte';
import { cursorHead } from './cursor-head.ts';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn<() => void>() }));

/** Resting head radius: SiteBlobCursor's 70 px diameter. */
const REST = 70 / 2;

/**
 * Time for the physics to come to rest. A GPU renders it in well under a second; a CI runner
 * renders WebGL in software: hundreds of milliseconds a frame, more for the first (shader compile).
 */
const REST_BUDGET = { timeout: 20_000 };

const layer = () => document.querySelector<HTMLElement>('[data-blob-cursor-layer]');

afterEach(() => {
	document.body.querySelector('#targets')?.remove();
});

describe('SiteBlobCursor over interactive targets', () => {
	it(
		'stays mounted and swells over a link, keeping the native cursor visible',
		{ timeout: 60_000 },
		async () => {
			const targets = document.createElement('div');
			targets.id = 'targets';
			targets.innerHTML = `<p style="margin:40px;width:200px">Plain text</p>
			<a href="#here" style="display:inline-block;margin:40px;padding:30px">A link</a>`;
			document.body.append(targets);
			await render(SiteBlobCursor, { pathname: '/' });
			await expect.poll(layer).not.toBeNull();

			await userEvent.hover(page.getByText('Plain text'));
			await expect.poll(() => Math.abs(cursorHead.r - REST), REST_BUDGET).toBeLessThan(1);

			await userEvent.hover(page.getByRole('link', { name: 'A link' }));
			await expect.poll(() => Math.abs(cursorHead.r - REST * 1.3), REST_BUDGET).toBeLessThan(1);
			expect(layer()).not.toBeNull();
			expect(getComputedStyle(page.getByRole('link').element()).cursor).toBe('pointer');
			expect(getComputedStyle(document.body).cursor).not.toBe('none');
		}
	);

	it(
		'attaches its goo to a chip on a card under the pointer, not to the card around it',
		{ timeout: 60_000 },
		async () => {
			const targets = document.createElement('div');
			targets.id = 'targets';
			targets.innerHTML = `<div data-goo="ring" style="margin:40px;width:360px;padding:24px;border:1px solid">
				<p>A card</p><span data-goo style="display:inline-block;padding:4px 8px">A chip</span>
			</div>`;
			document.body.append(targets);
			await render(SiteBlobCursor, { pathname: '/' });
			await expect.poll(layer).not.toBeNull();

			const goo = (element: Element) =>
				element instanceof HTMLElement ? element.style.getPropertyValue('--goo') : '';
			const chip = page.getByText('A chip').element();
			const card = targets.firstElementChild!;
			await userEvent.hover(page.getByText('A chip'));
			await expect.poll(() => goo(chip), REST_BUDGET).toBe('1.000');
			expect(goo(card)).toBe('');
		}
	);
});
