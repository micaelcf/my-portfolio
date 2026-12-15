import { describe, expect, it } from 'vite-plus/test';
import { type Spring, TRAVEL, dockTarget, letterTarget, stepSpring } from './dock.ts';

/** Runs 60 fps frames toward `target` for `seconds`; returns the largest position reached. */
function chase(spring: Spring, target: number, seconds: number): number {
	let peak = spring.x;
	for (let t = 0; t < seconds; t += 1 / 60) {
		stepSpring(spring, target, 1 / 60);
		peak = Math.max(peak, spring.x);
	}
	return peak;
}

describe('dock target', () => {
	it('runs from 0 at the top to 1 once TRAVEL of the hero is scrolled, clamped', () => {
		expect(dockTarget(0, 1000)).toBe(0);
		expect(dockTarget(1000 * TRAVEL * 0.5, 1000)).toBeCloseTo(0.5);
		expect(dockTarget(1000 * TRAVEL, 1000)).toBe(1);
		expect(dockTarget(5000, 1000)).toBe(1);
		expect(dockTarget(-40, 1000)).toBe(0);
	});
});

describe('letter stagger', () => {
	it('the first letter leaves with the portrait, later ones follow, all land together at 1', () => {
		const count = 11;
		expect(letterTarget(0.3, 0, count)).toBeGreaterThan(letterTarget(0.3, 5, count));
		expect(letterTarget(0.3, 5, count)).toBeGreaterThan(letterTarget(0.3, 10, count));
		for (let i = 0; i < count; i++) {
			expect(letterTarget(0, i, count)).toBe(0);
			expect(letterTarget(1, i, count)).toBe(1);
		}
	});

	it('stays monotonic in scroll for every letter, even for long names', () => {
		for (const count of [2, 11, 40]) {
			for (let i = 0; i < count; i++) {
				let previous = -1;
				for (let p = 0; p <= 1.0001; p += 0.01) {
					const value = letterTarget(p, i, count);
					expect(value).toBeGreaterThanOrEqual(previous);
					previous = value;
				}
				expect(previous).toBe(1);
			}
		}
	});
});

describe('flight spring', () => {
	it('chases the scroll with one soft overshoot, then rests exactly on the target', () => {
		const spring: Spring = { x: 0, v: 0 };
		const peak = chase(spring, 1, 2);
		expect(peak).toBeGreaterThan(1);
		expect(peak).toBeLessThan(1.05);
		expect(spring).toEqual({ x: 1, v: 0 });
	});

	it('lags behind a sudden jump (the flight follows the scroll speed)', () => {
		const spring: Spring = { x: 0, v: 0 };
		stepSpring(spring, 1, 1 / 60);
		expect(spring.x).toBeGreaterThan(0);
		expect(spring.x).toBeLessThan(0.1);
	});
});
