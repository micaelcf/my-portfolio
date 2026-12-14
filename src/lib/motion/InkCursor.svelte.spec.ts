import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import InkCursor from './InkCursor.svelte';
import { emulateCoarsePointer, emulateReducedMotion, resetEmulation, sleep } from './testing.ts';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn() }));

const layer = () => document.querySelector<HTMLElement>('[data-ink-cursor]');

beforeEach(() => {
	localStorage.removeItem('cursor');
});

afterEach(async () => {
	localStorage.removeItem('cursor');
	await resetEmulation();
});

/** Lets media-query listeners and effects settle before asserting absence. */
const settle = () => sleep(100);

describe('InkCursor mounting', () => {
	it('renders its layer when no disabling condition holds', async () => {
		await render(InkCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
	});

	it('renders on public paths that merely start with "admin"', async () => {
		await render(InkCursor, { pathname: '/administrator' });
		await expect.poll(layer).not.toBeNull();
	});

	it('does not render under (pointer: coarse)', async () => {
		await emulateCoarsePointer(true);
		await render(InkCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
	});

	it('does not render under reduced motion', async () => {
		await emulateReducedMotion(true);
		await render(InkCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
	});

	it("does not render when localStorage.cursor === 'off'", async () => {
		localStorage.setItem('cursor', 'off');
		await render(InkCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
	});

	it.each(['/admin', '/admin/projects', '/admin/projects/42'])(
		'does not render on %s',
		async (pathname) => {
			await render(InkCursor, { pathname });
			await settle();
			expect(layer()).toBeNull();
		}
	);

	it('unmounts when reduced motion turns on after mount', async () => {
		await render(InkCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		await emulateReducedMotion(true);
		await expect.poll(layer).toBeNull();
	});
});

describe('InkCursor zones', () => {
	async function renderZone() {
		const host = document.createElement('div');
		host.innerHTML = `
			<section data-cursor-zone style="padding:48px;width:600px">
				<h2 style="font-size:48px;margin:0">Zone heading</h2>
				<a href="#x" style="display:inline-block;font-size:32px;padding:8px">Zone link</a>
			</section>
			<div style="padding:48px;font-size:32px">Outside text</div>`;
		document.body.prepend(host);
		await render(InkCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		return host;
	}

	it('zones: visible over zone text, hidden over a link inside the zone, body cursor never none', async () => {
		const host = await renderZone();
		const ink = page.elementLocator(layer()!);

		await userEvent.hover(page.getByText('Zone heading'));
		await expect.element(ink).toBeVisible();
		expect(getComputedStyle(document.body).cursor).not.toBe('none');

		await userEvent.hover(page.getByText('Zone link'));
		await expect.element(ink).not.toBeVisible();
		expect(getComputedStyle(document.body).cursor).not.toBe('none');

		await userEvent.hover(page.getByText('Zone heading'));
		await expect.element(ink).toBeVisible();

		await userEvent.hover(page.getByText('Outside text'));
		await expect.element(ink).not.toBeVisible();
		expect(getComputedStyle(document.body).cursor).not.toBe('none');

		host.remove();
	});
});
