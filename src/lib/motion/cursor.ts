import { createSubscriber } from 'svelte/reactivity';
import { track } from '#lib/analytics.ts';

const KEY = 'cursor';

/** Window event fired when this tab changes the preference (`storage` covers other tabs). */
const PREFERENCE_EVENT = 'cursor-preference';

/** This tab's last choice while storage refuses writes (private mode); null when storage holds it. */
let unsaved: boolean | null = null;

function stored(): boolean {
	try {
		return localStorage.getItem(KEY) !== 'off';
	} catch {
		return true;
	}
}

const subscribe = createSubscriber((update) => {
	const onStorage = (event: StorageEvent) => {
		// `key === null`: another tab cleared the whole storage.
		if (event.key === null || event.key === KEY) update();
	};
	window.addEventListener(PREFERENCE_EVENT, update);
	window.addEventListener('storage', onStorage);
	return () => {
		window.removeEventListener(PREFERENCE_EVENT, update);
		window.removeEventListener('storage', onStorage);
	};
});

/**
 * The blob-cursor preference, reactive across this tab's toggle and other tabs:
 * `localStorage.cursor === 'off'` disables it; absent means on (also on the server).
 */
export const cursorPreference = {
	get current(): boolean {
		subscribe();
		return unsaved ?? stored();
	}
};

/** Persists the preference, notifies every reader and sends `cursor_toggle`. */
export function setCursorEnabled(enabled: boolean): void {
	try {
		if (enabled) localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, 'off');
		unsaved = null;
	} catch {
		// Storage unavailable (private mode): the choice still applies to this tab.
		unsaved = enabled;
	}
	window.dispatchEvent(new Event(PREFERENCE_EVENT));
	track('cursor_toggle', { enabled });
}
