import { describe, expect, it } from 'vite-plus/test';
import { clampView, containSize, detailScale, FIT, zoomAt } from './lightbox.ts';

const stage = { width: 1000, height: 800 };
const fit = containSize({ width: 1600, height: 1000 }, stage);

describe('lightbox geometry', () => {
	it('fits the image inside the stage, keeping its aspect ratio', () => {
		expect(fit).toEqual({ width: 1000, height: 625 });
	});

	it('zooms to the natural size, but at least twice the fitted size', () => {
		expect(detailScale({ width: 4000, height: 2500 }, fit)).toBe(4);
		expect(detailScale({ width: 1600, height: 1000 }, fit)).toBe(2);
	});

	it('keeps the detail under the pointer in place while zooming', () => {
		const point = { x: 200, y: 100 };
		const view = zoomAt(FIT, 1.6, point, fit, stage, 4);
		// The image point under the pointer, in fitted-image pixels, before and after.
		const before = { x: point.x - FIT.x, y: point.y - FIT.y };
		const after = { x: (point.x - view.x) / 1.6, y: (point.y - view.y) / 1.6 };

		expect(view.scale).toBe(1.6);
		expect(after.x).toBeCloseTo(before.x);
		expect(after.y).toBeCloseTo(before.y);
	});

	it('never zooms below fit or above the limit, and never pans past an edge', () => {
		expect(zoomAt(FIT, 0.2, { x: 0, y: 0 }, fit, stage, 4)).toEqual(FIT);
		expect(zoomAt(FIT, 9, { x: 0, y: 0 }, fit, stage, 4).scale).toBe(4);
		// 2× is 2000×1250 on a 1000×800 stage: at most 500 px sideways and 225 px up or down.
		expect(clampView({ scale: 2, x: 900, y: -900 }, fit, stage)).toEqual({
			scale: 2,
			x: 500,
			y: -225
		});
	});
});
