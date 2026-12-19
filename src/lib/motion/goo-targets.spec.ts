import { describe, expect, it } from 'vite-plus/test';
import { GOO_ATTACH, gooCandidate, gooDistance, pickGooTarget } from './goo-targets.ts';
import type { GooShape } from './goo-targets.ts';

/** A 100×40 chip at (200, 100) with 6 px corners. */
const chip: GooShape = { x: 200, y: 100, hx: 50, hy: 20, corner: 6, ring: false };
/** A 400 px wide card outline at (200, 400). */
const card: GooShape = { x: 200, y: 400, hx: 200, hy: 100, corner: 12, ring: true };
/** A circle of radius 150 (the portrait blob). */
const blob: GooShape = { x: 800, y: 300, hx: 0, hy: 0, corner: 150, ring: false };

const candidate = gooCandidate<string>;

describe('gooDistance', () => {
	it('measures a rounded box from outside, along its sides and past its rounded corners', () => {
		expect(gooDistance(chip, 200, 100 - 20 - 15)).toBeCloseTo(15);
		expect(gooDistance(chip, 250 + 30, 100)).toBeCloseTo(30);
		// Corner centre (244, 86): the distance past the corner is radial from it.
		expect(gooDistance(chip, 244 + 30, 86 - 40)).toBeCloseTo(50 - 6);
	});

	it('is negative inside a solid target and grows deeper toward its centre', () => {
		expect(gooDistance(chip, 200, 100)).toBeCloseTo(-20);
		expect(gooDistance(chip, 240, 100)).toBeCloseTo(-10);
	});

	it('treats a ring as its 1 px outline, from inside the card as from outside', () => {
		expect(gooDistance(card, 200, 400)).toBeCloseTo(100 - 1);
		expect(gooDistance(card, 200, 400 - 100 - 20)).toBeCloseTo(20);
		expect(gooDistance(card, 200, 400 - 100 + 0.5)).toBeLessThanOrEqual(0);
	});

	it('measures a circle radially', () => {
		expect(gooDistance(blob, 800 + 150 + 40, 300)).toBeCloseTo(40);
		expect(gooDistance(blob, 800, 300 - 150 - 25)).toBeCloseTo(25);
	});

	it('follows a polar outline: point 0 at the top, clockwise on screen', () => {
		// Radius 100 at the top, 140 on the right, 60 at the bottom, 120 on the left.
		const rim: GooShape = { ...blob, polar: [100, 140, 60, 120] };
		expect(gooDistance(rim, 800, 300 - 110)).toBeCloseTo(10);
		expect(gooDistance(rim, 800 + 150, 300)).toBeCloseTo(10);
		expect(gooDistance(rim, 800, 300 + 70)).toBeCloseTo(10);
		expect(gooDistance(rim, 800 - 110, 300)).toBeCloseTo(-10);
	});
});

describe('pickGooTarget', () => {
	const a = 'a';
	const b = 'b';
	const head = 35;

	it('attaches to the nearest target once the head edge is within reach, and not beyond', () => {
		const reach = head + head * GOO_ATTACH;
		const near = candidate(a, chip, 200, 100 - 20 - (reach - 5));
		expect(pickGooTarget([near], head)).toBe(a);
		const far = candidate(a, chip, 200, 100 - 20 - (reach + 5));
		expect(pickGooTarget([far], head)).toBeNull();
	});

	it('prefers the closer of two targets in reach', () => {
		const x = 600;
		const y = 300;
		const left: GooShape = { ...chip, x: x - 50 - 40, y };
		const right: GooShape = { ...chip, x: x + 50 + 20, y };
		expect(pickGooTarget([candidate(a, left, x, y), candidate(b, right, x, y)], head)).toBe(b);
	});

	it('prefers the smallest solid target under the pointer over a closer edge', () => {
		// Pointer inside the blob near its rim, with a chip's edge 10 px away.
		const x = 800 + 140;
		const y = 300;
		const beside: GooShape = { ...chip, x: x + 10 + 50, y };
		const picked = pickGooTarget([candidate(a, blob, x, y), candidate(b, beside, x, y)], head);
		expect(picked).toBe(a);
		const inner: GooShape = { ...chip, x, y };
		expect(pickGooTarget([candidate(a, blob, x, y), candidate(b, inner, x, y)], head)).toBe(b);
	});

	it('reaches for a card border from inside the card only, and only near the border', () => {
		expect(pickGooTarget([candidate(a, card, 200, 400)], head)).toBeNull();
		expect(pickGooTarget([candidate(a, card, 200, 400 - 100 + 30)], head)).toBe(a);
		expect(pickGooTarget([candidate(a, card, 200, 400 - 100 - 10)], head)).toBeNull();
	});

	it('lets a chip on a card win over the card border, under the pointer or nearer the head', () => {
		// A chip on the card's bottom row, 10 px above its border.
		const onCard: GooShape = { ...chip, x: 200, y: 400 + 100 - 10 - 20 };
		const pick = (x: number, y: number) =>
			pickGooTarget([candidate(a, card, x, y), candidate(b, onCard, x, y)], head);
		// On the chip, a few px from the card border.
		expect(pick(200, 400 + 100 - 15)).toBe(b);
		// Beside the chip, closer to the card border (3 px) than to the chip (12 px).
		expect(pick(250 + 8, 400 + 100 - 4)).toBe(b);
		// Elsewhere on the card the border still takes the goo.
		expect(pick(30, 400 - 100 + 20)).toBe(a);
	});

	it("prefers the card's own chip to a nearer chip on the next card, with the head past the border", () => {
		const c = 'c';
		const onCard: GooShape = { ...chip, x: 200, y: 400 + 100 - 10 - 20 };
		// The next card's chip, 30 px below this card.
		const nextCard: GooShape = { ...chip, x: 330, y: 500 + 30 + 20 };
		// The pointer just inside this card's bottom, right of its chip; the head hangs below it.
		const [px, py] = [262, 497];
		const [x, y] = [px + 25, py + 25];
		const candidates = [
			gooCandidate(a, card, x, y, px, py),
			gooCandidate(b, onCard, x, y, px, py),
			gooCandidate(c, nextCard, x, y, px, py)
		];
		expect(candidates[2].distance).toBeLessThan(candidates[1].distance);
		expect(pickGooTarget(candidates, head)).toBe(b);
	});

	it('keeps the nearer of a card border and a solid target outside the card', () => {
		const outside: GooShape = { ...chip, x: 200, y: 400 - 100 - 30 - 20 };
		const pick = (y: number) =>
			pickGooTarget([candidate(a, card, 200, y), candidate(b, outside, 200, y)], head);
		expect(pick(400 - 100 + 5)).toBe(a);
	});

	it('judges "under the pointer" at the pointer and reach from the head centre', () => {
		// A top-left hotspot: the pointer on the chip's bottom edge, the head centre 25 px down-right
		// of it, inside a button below the chip.
		const button: GooShape = { ...chip, y: 160, hx: 100, hy: 30 };
		const [px, py] = [160, 115];
		const [x, y] = [px + 25, py + 25];
		const picked = pickGooTarget(
			[candidate(a, chip, x, y, px, py), candidate(b, button, x, y, px, py)],
			head
		);
		expect(picked).toBe(a);
		// The head over the chip with the pointer off it: in reach, not under the pointer.
		const off = candidate(a, chip, 200, 100, 200 - 50 - 5, 100 - 20 - 5);
		expect(off.inside).toBe(false);
		expect(off.distance).toBeCloseTo(-20);
	});
});
