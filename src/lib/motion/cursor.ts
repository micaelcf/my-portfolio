import { track } from '#lib/analytics.ts';

const KEY = 'cursor';

/** Window event fired when the blob-cursor preference changes in this tab. */
export const CURSOR_PREFERENCE_EVENT = 'cursor-preference';

/** `localStorage.cursor === 'off'` disables the site cursor; absent means on. */
export function cursorEnabled(): boolean {
	try {
		return localStorage.getItem(KEY) !== 'off';
	} catch {
		return true;
	}
}

/** Persists the preference, notifies mounted cursors and sends `cursor_toggle`. */
export function setCursorEnabled(enabled: boolean): void {
	try {
		if (enabled) localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, 'off');
	} catch {
		// Storage unavailable (private mode): the choice still applies to this page.
	}
	window.dispatchEvent(new CustomEvent(CURSOR_PREFERENCE_EVENT, { detail: enabled }));
	track('cursor_toggle', { enabled });
}
