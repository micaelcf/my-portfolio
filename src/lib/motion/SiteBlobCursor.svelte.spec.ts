import { Color } from 'three';
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi
} from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import SiteBlobCursor from './SiteBlobCursor.svelte';
import { HOTSPOT_LEAD } from './blob-cursor.ts';
import { setCursorEnabled } from './cursor.ts';
import { cursorHead } from './cursor-head.ts';
import { emulateCoarsePointer, emulateReducedMotion, resetEmulation, sleep } from './testing.ts';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn<() => void>() }));

const DARK_ACCENT = '#bef264';
const LIGHT_ACCENT = '#4d7c0f';

const layer = () => document.querySelector<HTMLElement>('[data-blob-cursor-layer]');
const html = document.documentElement;

/** Lets media-query listeners and effects settle before asserting absence. */
const settle = () => sleep(100);

/**
 * Time for the physics to come to rest. A GPU renders it in well under a second; a CI runner
 * renders WebGL in software: hundreds of milliseconds a frame, more for the first (shader compile).
 */
const REST_BUDGET = { timeout: 20_000 };

const tokens = document.createElement('style');

beforeAll(() => {
	tokens.textContent = `:root { --accent: ${DARK_ACCENT}; } [data-theme='light'] { --accent: ${LIGHT_ACCENT}; }`;
	document.head.append(tokens);
});

afterAll(() => tokens.remove());

beforeEach(() => {
	localStorage.removeItem('cursor');
});

afterEach(async () => {
	localStorage.removeItem('cursor');
	delete html.dataset.theme;
	vi.restoreAllMocks();
	await resetEmulation();
});

describe('SiteBlobCursor mounting', () => {
	it('renders a fixed full-viewport layer and keeps the native cursor visible', async () => {
		const field = document.createElement('input');
		document.body.append(field);
		try {
			await render(SiteBlobCursor, { pathname: '/' });
			await expect.poll(layer).not.toBeNull();
			const style = getComputedStyle(layer()!);
			expect(style.position).toBe('fixed');
			expect(style.pointerEvents).toBe('none');
			expect(style.zIndex).toBe('60');
			expect(layer()!.querySelector('.blob-cursor > canvas')).not.toBeNull();
			expect(html.style.cursor).toBe('');
			expect(getComputedStyle(document.body).cursor).not.toBe('none');
			expect(getComputedStyle(field).cursor).not.toBe('none');
		} finally {
			field.remove();
		}
	});

	it(
		'publishes a head half the React Bits default size resting down-right of the pointer, its rim on it',
		{ timeout: 60_000 },
		async () => {
			await render(SiteBlobCursor, { pathname: '/' });
			await expect.poll(layer).not.toBeNull();
			document.documentElement.dispatchEvent(
				new PointerEvent('pointermove', {
					clientX: 200,
					clientY: 150,
					pointerType: 'mouse',
					bubbles: true
				})
			);
			// The head swells in with a springy overshoot, then rests at half of 140 px across, its
			// centre down-right of the pointer so the pointer sits on its top-left rim.
			await expect.poll(() => Math.abs(cursorHead.r - 70 / 2), REST_BUDGET).toBeLessThan(1);
			const lead = (70 / 2) * HOTSPOT_LEAD;
			await expect
				.poll(
					() => Math.hypot(cursorHead.x - (200 + lead), cursorHead.y - (150 + lead)),
					REST_BUDGET
				)
				.toBeLessThan(4);
		}
	);

	it('renders on public paths that merely start with "admin"', async () => {
		await render(SiteBlobCursor, { pathname: '/administrator' });
		await expect.poll(layer).not.toBeNull();
	});

	it('does not render under (pointer: coarse)', async () => {
		await emulateCoarsePointer(true);
		await render(SiteBlobCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
		expect(html.style.cursor).toBe('');
	});

	it('does not render under reduced motion', async () => {
		await emulateReducedMotion(true);
		await render(SiteBlobCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
	});

	it("does not render when localStorage.cursor === 'off'", async () => {
		localStorage.setItem('cursor', 'off');
		await render(SiteBlobCursor, { pathname: '/' });
		await settle();
		expect(layer()).toBeNull();
	});

	it.each(['/admin', '/admin/projects', '/admin/projects/42'])(
		'does not render on %s',
		async (pathname) => {
			await render(SiteBlobCursor, { pathname });
			await settle();
			expect(layer()).toBeNull();
		}
	);

	it('unmounts when the cursor preference is switched off, and returns when switched on', async () => {
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		setCursorEnabled(false);
		await expect.poll(layer).toBeNull();
		expect(html.style.cursor).toBe('');
		setCursorEnabled(true);
		await expect.poll(layer).not.toBeNull();
	});

	it('follows a preference change made in another tab', async () => {
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		localStorage.setItem('cursor', 'off');
		window.dispatchEvent(new StorageEvent('storage', { key: 'cursor', newValue: 'off' }));
		await expect.poll(layer).toBeNull();
		localStorage.removeItem('cursor');
		window.dispatchEvent(new StorageEvent('storage', { key: 'cursor', newValue: null }));
		await expect.poll(layer).not.toBeNull();
	});

	it('honours the in-tab choice when storage refuses it (private mode)', async () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('quota', 'QuotaExceededError');
		});
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		setCursorEnabled(false);
		await expect.poll(layer).toBeNull();
		setCursorEnabled(true);
		await expect.poll(layer).not.toBeNull();
	});

	it('unmounts when reduced motion turns on after mount', async () => {
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(layer).not.toBeNull();
		await emulateReducedMotion(true);
		await expect.poll(layer).toBeNull();
	});
});

describe('SiteBlobCursor color', () => {
	it('paints with --accent and follows a theme flip', async () => {
		const tint = vi.spyOn(Color.prototype, 'set');
		const painted = () => tint.mock.calls.map(([value]) => value);
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(painted).toContain(DARK_ACCENT);
		expect(painted()).not.toContain(LIGHT_ACCENT);

		html.dataset.theme = 'light';
		await expect.poll(painted).toContain(LIGHT_ACCENT);
	});

	it('shows exactly --accent on screen (no tone mapping), so goo targets in accent match it', async () => {
		const onScreen = () => `#${new Color(cursorHead.color).getHexString()}`;
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(onScreen).toBe(DARK_ACCENT);
		html.dataset.theme = 'light';
		await expect.poll(onScreen).toBe(LIGHT_ACCENT);
	});

	it('marks <html> with data-blob-cursor while it shows', async () => {
		await render(SiteBlobCursor, { pathname: '/' });
		await expect.poll(() => html.dataset.blobCursor).toBe('');
		setCursorEnabled(false);
		await expect.poll(() => html.dataset.blobCursor).toBeUndefined();
	});
});
