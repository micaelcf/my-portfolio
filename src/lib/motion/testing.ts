// Browser-spec helpers: real media emulation through the Chromium DevTools protocol.
import { cdp } from 'vite-plus/test/browser';

export async function emulateReducedMotion(reduce: boolean): Promise<void> {
	await cdp().send('Emulation.setEmulatedMedia', {
		features: reduce ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : []
	});
}

/** Touch emulation makes `(pointer: coarse)` match and `(pointer: fine)` stop matching. */
export async function emulateCoarsePointer(coarse: boolean): Promise<void> {
	await cdp().send(
		'Emulation.setTouchEmulationEnabled',
		coarse ? { enabled: true, maxTouchPoints: 5 } : { enabled: false }
	);
}

export async function resetEmulation(): Promise<void> {
	await emulateReducedMotion(false);
	await emulateCoarsePointer(false);
}

export function sleep(ms: number): Promise<void> {
	const { promise, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, ms);
	return promise;
}

/** A 200×200 inline image, usable without a server. */
export const PORTRAIT_SRC =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#4d7c0f"/></svg>'
	);
