import { track as vercelTrack } from '@vercel/analytics';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vite-plus/test';
import { track } from './analytics.ts';

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));

const forwarded = vi.mocked(vercelTrack);

describe('track', () => {
	beforeEach(() => {
		forwarded.mockClear();
	});

	it.each(['theme_toggle', 'resume_download', 'contact_submit', 'cursor_toggle'] as const)(
		'forwards %s with its props',
		(name) => {
			track(name, { locale: 'en' });
			expect(forwarded).toHaveBeenCalledTimes(1);
			expect(forwarded).toHaveBeenCalledWith(name, { locale: 'en' });
		}
	);

	it('forwards without props', () => {
		track('theme_toggle');
		expect(forwarded).toHaveBeenCalledWith('theme_toggle', undefined);
	});

	it('accepts exactly the four event names at type level', () => {
		expectTypeOf(track)
			.parameter(0)
			.toEqualTypeOf<'theme_toggle' | 'resume_download' | 'contact_submit' | 'cursor_toggle'>();
		// @ts-expect-error unknown event names do not type-check
		track('page_scroll');
		// @ts-expect-error names are case-sensitive
		track('Theme_Toggle');
		expect(forwarded).not.toHaveBeenCalled();
	});

	it('ignores unknown names at runtime', () => {
		const untyped = track as (name: string, props?: Record<string, string>) => void;
		untyped('page_scroll');
		untyped('');
		untyped('__proto__');
		untyped('theme_toggle ');
		expect(forwarded).not.toHaveBeenCalled();
	});
});
