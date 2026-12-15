import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import BlobCursor from './BlobCursor.svelte';
import { resolveSettings } from './blob-cursor.ts';

const canvases = (scope: ParentNode) => scope.querySelectorAll('.blob-cursor > canvas');

describe('BlobCursor', () => {
	it('renders exactly one canvas inside its .blob-cursor root', async () => {
		const { container } = await render(BlobCursor);
		expect(container.querySelectorAll('.blob-cursor')).toHaveLength(1);
		expect(canvases(container)).toHaveLength(1);
	});

	it('hides the parent cursor with hideCursor and restores the previous one when turned off', async () => {
		const { container, rerender } = await render(BlobCursor);
		expect(container.style.cursor).toBe('none');
		await rerender({ hideCursor: false });
		expect(container.style.cursor).toBe('');
		await rerender({ hideCursor: true });
		expect(container.style.cursor).toBe('none');
	});

	it('leaves the parent cursor alone with hideCursor={false}', async () => {
		const { container } = await render(BlobCursor, { hideCursor: false });
		expect(container.style.cursor).toBe('');
	});

	it('hides the cursor on cursorTarget instead of the parent', async () => {
		const target = document.createElement('div');
		target.style.cursor = 'crosshair';
		document.body.append(target);
		try {
			const { container, unmount } = await render(BlobCursor, { cursorTarget: target });
			expect(target.style.cursor).toBe('none');
			expect(container.style.cursor).toBe('');
			await unmount();
			expect(target.style.cursor).toBe('crosshair');
		} finally {
			target.remove();
		}
	});

	it('removes its canvas and restores the cursor on unmount', async () => {
		const { container, unmount } = await render(BlobCursor);
		expect(canvases(container)).toHaveLength(1);
		await unmount();
		expect(canvases(document)).toHaveLength(0);
		expect(container.style.cursor).toBe('');
	});

	it('applies the blend mode to its root', async () => {
		const { container, rerender } = await render(BlobCursor, { blend: 'difference' });
		const root = container.querySelector<HTMLElement>('.blob-cursor');
		expect(root?.style.mixBlendMode).toBe('difference');
		await rerender({ blend: 'screen' });
		expect(root?.style.mixBlendMode).toBe('screen');
	});
});

describe('BlobCursor settings', () => {
	it('uses the upstream defaults', () => {
		expect(resolveSettings({})).toEqual({
			material: 'chrome',
			color: '#3B82F6',
			size: 140,
			morph: 0,
			morphSpeed: 0.4,
			depth: 1,
			trail: 16,
			lag: 0.55,
			goo: 1,
			stretch: 0.6,
			wobble: 1,
			drip: 0,
			splash: true,
			splashCount: 6,
			splashSpeed: 0.5,
			splashSize: 0.5,
			splashGravity: 0,
			regrow: 0.5,
			shine: 1,
			shadow: false,
			blend: 'normal',
			hideCursor: true
		});
	});

	it('clamps out-of-range numbers and rounds the counts', () => {
		const settings = resolveSettings({
			trail: 99,
			size: 4,
			morph: 2,
			lag: -1,
			splashCount: 0,
			drip: 1.5
		});
		expect(settings.trail).toBe(16);
		expect(settings.size).toBe(12);
		expect(settings.morph).toBe(1);
		expect(settings.lag).toBe(0);
		expect(settings.splashCount).toBe(1);
		expect(settings.drip).toBe(1);
		expect(resolveSettings({ trail: 3.6, size: 900, splashCount: 40 })).toMatchObject({
			trail: 4,
			size: 400,
			splashCount: 32
		});
	});

	it('falls back to chrome and normal for unknown material and blend', () => {
		// @ts-expect-error -- untyped callers can pass anything; the component must not break.
		const settings = resolveSettings({ material: 'gold', blend: 'darken' });
		expect(settings.material).toBe('chrome');
		expect(settings.blend).toBe('normal');
	});
});
