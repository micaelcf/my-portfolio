import { describe, expect, it } from 'vite-plus/test';
import { yearsSince } from './years.ts';

describe('yearsSince', () => {
	const today = new Date('2026-12-15T12:00:00Z');

	it('counts whole years to the current month, never rounding up', () => {
		expect(yearsSince('2020-12', today)).toBe(6);
		expect(yearsSince('2021-01', today)).toBe(5);
		// 5 years and 11 months is still 5.
		expect(yearsSince('2021-01', new Date('2026-12-31T23:59:59Z'))).toBe(5);
		expect(yearsSince('2021-01', new Date('2027-01-01T00:00:00Z'))).toBe(6);
	});

	it('is 0 for a start in the current year or the future', () => {
		expect(yearsSince('2026-03', today)).toBe(0);
		expect(yearsSince('2027-01', today)).toBe(0);
	});
});
