import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emulateReducedMotion, resetEmulation } from '#lib/motion/testing.ts';
import NowStrip from './NowStrip.svelte';

const props = {
	now: null,
	location: 'Belém, Brazil',
	timezone: 'America/Belem',
	availability: null,
	resumeLocales: [],
	locale: 'en' as const
};

const yearsTile = () => document.querySelector('[data-metric="years"] dd')?.textContent?.trim();

beforeEach(async () => {
	// Reduced motion shows the final number at once, without the count-up.
	await emulateReducedMotion(true);
	// The strip asks /api/github after mount; keep the test off the network.
	vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	await resetEmulation();
});

describe('NowStrip years tile', () => {
	it("counts whole years from the career start on the viewer's clock, not the cached page's", async () => {
		// The ISR page was rendered in 2026 (5 years since 2021-01); the visitor arrives in 2028.
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2028-02-01T12:00:00Z') });
		await render(NowStrip, {
			...props,
			stats: { since: '2021-01', companies: 3, caseStudies: 2 }
		});
		await expect.poll(yearsTile).toBe('7+');
	});

	it('shows 0+ without any experience', async () => {
		await render(NowStrip, {
			...props,
			stats: { since: null, companies: 0, caseStudies: 0 }
		});
		await expect.poll(yearsTile).toBe('0+');
	});
});
