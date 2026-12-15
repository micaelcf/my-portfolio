import { page } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import CursorToggle from './CursorToggle.svelte';

vi.mock('#lib/analytics.ts', () => ({ track: vi.fn<() => void>() }));

const toggle = () => page.getByRole('button', { name: 'Blob cursor' });

/** What another tab does: write storage there, which fires `storage` here. */
function otherTabWrites(value: string | null) {
	if (value === null) localStorage.removeItem('cursor');
	else localStorage.setItem('cursor', value);
	window.dispatchEvent(new StorageEvent('storage', { key: 'cursor', newValue: value }));
}

beforeEach(() => {
	localStorage.removeItem('cursor');
});

afterEach(() => {
	localStorage.removeItem('cursor');
	vi.restoreAllMocks();
});

describe('CursorToggle', () => {
	it('reflects the stored preference', async () => {
		localStorage.setItem('cursor', 'off');
		await render(CursorToggle);
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false');
	});

	it('persists the choice when clicked', async () => {
		await render(CursorToggle);
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true');
		await toggle().click();
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false');
		expect(localStorage.getItem('cursor')).toBe('off');
		await toggle().click();
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true');
		expect(localStorage.getItem('cursor')).toBeNull();
	});

	it('follows a change made in another tab', async () => {
		await render(CursorToggle);
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true');
		otherTabWrites('off');
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false');
		otherTabWrites(null);
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true');
	});

	it('keeps the in-tab choice when storage refuses it (private mode)', async () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('quota', 'QuotaExceededError');
		});
		await render(CursorToggle);
		await toggle().click();
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'false');
		await toggle().click();
		await expect.element(toggle()).toHaveAttribute('aria-pressed', 'true');
	});
});
