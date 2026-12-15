import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { page, userEvent } from 'vite-plus/test/browser';
import { render } from 'vitest-browser-svelte';
import SiteBlobCursor from './SiteBlobCursor.svelte';
import { cursorHead } from './cursor-head.ts';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn<() => void>() }));

/** Resting head radius: SiteBlobCursor's 70 px diameter. */
const REST = 70 / 2;

const layer = () => document.querySelector<HTMLElement>('[data-blob-cursor-layer]');

afterEach(() => {
	document.body.querySelector('#targets')?.remove();
});

describe('SiteBlobCursor over interactive targets', () => {
	it('stays mounted and swells over a link, keeping the native cursor visible', async () => {
		const targets = document.createElement('div');
		targets.id = 'targets';
		targets.innerHTML = `<p style="margin:40px;width:200px">Plain text</p>
			<a href="#here" style="display:inline-block;margin:40px;padding:30px">A link</a>`;
		document.body.append(targets);
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();

		await userEvent.hover(page.getByText('Plain text'));
		await expect.poll(() => Math.abs(cursorHead.r - REST), { timeout: 4000 }).toBeLessThan(1);

		await userEvent.hover(page.getByRole('link', { name: 'A link' }));
		await expect.poll(() => Math.abs(cursorHead.r - REST * 1.3), { timeout: 4000 }).toBeLessThan(1);
		expect(layer()).not.toBeNull();
		expect(getComputedStyle(page.getByRole('link').element()).cursor).toBe('pointer');
		expect(getComputedStyle(document.body).cursor).not.toBe('none');
	});
});
