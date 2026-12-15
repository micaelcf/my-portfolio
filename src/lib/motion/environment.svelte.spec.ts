// The motion specs assume the test browser behaves like a desktop: a fine pointer that hovers and
// no reduced-motion preference (they switch either off through CDP when a case needs it). When a
// runner breaks that, this spec names the culprit instead of a dozen pointer specs timing out.
import { describe, expect, it } from 'vite-plus/test';

describe('browser test environment', () => {
	it('reports a fine, hovering pointer and no reduced-motion preference', () => {
		expect({
			pointerFine: matchMedia('(pointer: fine)').matches,
			hover: matchMedia('(hover: hover)').matches,
			reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
			userAgent: navigator.userAgent
		}).toMatchObject({ pointerFine: true, hover: true, reducedMotion: false });
	});
});
