import type { YearMonth } from '#lib/content/docs.ts';

/** Whole years from `start` (`YYYY-MM`) to `today`'s month, in UTC; never negative. */
export function yearsSince(start: YearMonth, today: Date): number {
	const months =
		today.getUTCFullYear() * 12 +
		today.getUTCMonth() -
		(Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1);
	return Math.max(0, Math.floor(months / 12));
}
