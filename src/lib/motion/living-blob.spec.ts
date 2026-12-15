import { describe, expect, it } from 'vite-plus/test';
import {
	BLOB_COS,
	BLOB_POINTS,
	BLOB_SIN,
	CALM_PATH,
	REST_MEMBRANE_PATH,
	REST_PATH,
	blobPath
} from './blob.ts';
import {
	type BlobState,
	blobRadii,
	createBlob,
	flow,
	neckPath,
	pointerAt,
	pointerAway,
	press,
	release,
	stepBlob,
	tap
} from './living-blob.ts';

const NUMBER = String.raw`-?\d+\.\d{4}`;
const CLOSED_PATH = new RegExp(
	`^M${NUMBER} ${NUMBER}(C${NUMBER} ${NUMBER} ${NUMBER} ${NUMBER} ${NUMBER} ${NUMBER}){${BLOB_POINTS}}Z$`
);

/** Runs `seconds` of 60 fps frames; returns whether the last step was still moving. */
function run(state: BlobState, seconds: number): boolean {
	let moving = false;
	for (let t = 0; t < seconds; t += 1 / 60) moving = stepBlob(state, 1 / 60);
	return moving;
}

/** Largest spring offset among the rim points facing direction (x, y). */
function facingOffset(state: BlobState, x: number, y: number): number {
	let best = Number.NEGATIVE_INFINITY;
	for (let i = 0; i < BLOB_POINTS; i++) {
		if (BLOB_COS[i] * x + BLOB_SIN[i] * y > 0.9) best = Math.max(best, state.offset[i]);
	}
	return best;
}

describe('blob paths', () => {
	it('server-rendered shapes are valid closed curves and the blob is not the calm circle', () => {
		for (const path of [REST_PATH, REST_MEMBRANE_PATH, CALM_PATH])
			expect(path).toMatch(CLOSED_PATH);
		expect(REST_PATH).not.toBe(CALM_PATH);
	});

	it('the first live frame reproduces the server-rendered blob (no hydration jump)', () => {
		const shape = new Float64Array(BLOB_POINTS);
		const membrane = new Float64Array(BLOB_POINTS);
		blobRadii(createBlob(), 0, shape, membrane);
		expect(blobPath(shape)).toBe(REST_PATH);
		expect(blobPath(membrane)).toBe(REST_MEMBRANE_PATH);
	});
});

describe('pointer physics', () => {
	it('bulges toward a near pointer, only on the facing side, then relaxes once it leaves', () => {
		const blob = createBlob();
		pointerAt(blob, 0.02, 0.5, 0);
		expect(run(blob, 1)).toBe(true);
		expect(facingOffset(blob, -1, 0)).toBeGreaterThan(0.03);
		expect(facingOffset(blob, 1, 0)).toBeLessThan(0.005);

		pointerAway(blob);
		expect(run(blob, 6)).toBe(false);
		expect(blob.offset.every((offset) => offset === 0)).toBe(true);
	});

	it('ignores a far pointer: the rim stays at rest', () => {
		const blob = createBlob();
		pointerAt(blob, 2.5, 0.5, 0);
		expect(run(blob, 1)).toBe(false);
		expect(blob.offset.every((offset) => offset === 0)).toBe(true);
	});

	it('a fast move toward the centre dents the facing rim compared with a still pointer', () => {
		const still = createBlob();
		pointerAt(still, 0.1, 0.5, 0);
		stepBlob(still, 1 / 60);
		const moving = createBlob();
		pointerAt(moving, 0.02, 0.5, 0);
		pointerAt(moving, 0.1, 0.5, 16);
		stepBlob(moving, 1 / 60);
		expect(facingOffset(moving, -1, 0)).toBeLessThan(facingOffset(still, -1, 0));
	});

	it('press squashes the pressed side inward, release springs back past rest and settles', () => {
		const blob = createBlob();
		pointerAt(blob, 0.5, 0.1, 0);
		press(blob, 0.5, 0.1);
		run(blob, 0.6);
		expect(facingOffset(blob, 0, -1)).toBeLessThan(-0.03);

		release(blob);
		pointerAway(blob); // no bulge target: any rise past rest is the spring's own overshoot
		let peak = Number.NEGATIVE_INFINITY;
		for (let t = 0; t < 0.5; t += 1 / 60) {
			stepBlob(blob, 1 / 60);
			peak = Math.max(peak, facingOffset(blob, 0, -1));
		}
		expect(peak).toBeGreaterThan(0.01); // overshoot: a gel jiggle, not a slow creep
		expect(run(blob, 6)).toBe(false);
	});

	it('a touch tap gives one jiggle that dies out', () => {
		const blob = createBlob();
		tap(blob, 0.8, 0.5);
		run(blob, 0.1);
		expect(Math.max(...blob.offset.map(Math.abs))).toBeGreaterThan(0.01);
		expect(run(blob, 6)).toBe(false);
	});
});

describe('settled', () => {
	it('eases into the calm circle and ignores pointer, press and tap', () => {
		const blob = createBlob(true);
		pointerAt(blob, 0.02, 0.5, 0);
		press(blob, 0.02, 0.5);
		tap(blob, 0.02, 0.5);
		expect(run(blob, 3)).toBe(false);
		expect(blob.offset.every((offset) => offset === 0)).toBe(true);
		const shape = new Float64Array(BLOB_POINTS);
		const membrane = new Float64Array(BLOB_POINTS);
		blobRadii(blob, 12_345, shape, membrane);
		expect(blobPath(shape)).toBe(CALM_PATH);
		expect(blobPath(membrane)).toBe(CALM_PATH);
	});

	it('is near the circle well within a second', () => {
		const blob = createBlob(true);
		run(blob, 1);
		expect(blob.calm).toBeLessThan(0.05);
	});
});

describe('carried motion', () => {
	it('elongates the rim along the motion, settled or not, then calms down', () => {
		for (const settled of [false, true]) {
			const blob = createBlob(settled);
			flow(blob, 0, -3); // carried upward
			run(blob, 0.15);
			const along = Math.max(facingOffset(blob, 0, -1), facingOffset(blob, 0, 1));
			const across = Math.max(facingOffset(blob, 1, 0), facingOffset(blob, -1, 0));
			expect(along).toBeGreaterThan(across + 0.005);
			expect(run(blob, 4)).toBe(false);
		}
	});
});

describe('goo neck toward the cursor head', () => {
	const circle = new Float64Array(BLOB_POINTS).fill(0.44);
	/** Width of the neck where it leaves the blob (distance between its two roots). */
	const rootWidth = (path: string) => {
		const numbers = [...path.matchAll(/-?\d+\.\d+/g)].map((m) => Number(m[0]));
		const [x1, y1] = numbers;
		const [x2, y2] = numbers.slice(-2);
		return Math.hypot(x1 - x2, y1 - y2);
	};

	it('joins a head just outside the rim, narrows as it pulls away, and lets go out of reach', () => {
		const near = neckPath(circle, 0.5 + 0.44 + 0.12, 0.5, 0.1);
		const far = neckPath(circle, 0.5 + 0.44 + 0.22, 0.5, 0.1);
		expect(near).toMatch(/^M.*Z$/);
		expect(far).toMatch(/^M.*Z$/);
		expect(rootWidth(far)).toBeLessThan(rootWidth(near));
		expect(neckPath(circle, 0.5 + 0.44 + 0.1 * 2.7, 0.5, 0.1)).toBe('');
	});

	it('grows toward the head on any side', () => {
		const left = neckPath(circle, 0.5 - 0.6, 0.5, 0.1);
		const xs = [...left.matchAll(/-?\d+\.\d+/g)]
			.map((m) => Number(m[0]))
			.filter((_, i) => i % 2 === 0);
		expect(Math.min(...xs)).toBeLessThan(0);
		expect(Math.max(...xs)).toBeLessThan(0.5);
	});

	it('is empty with no head, or with the head inside the blob', () => {
		expect(neckPath(circle, 1.2, 0.5, 0)).toBe('');
		expect(neckPath(circle, 0.6, 0.5, 0.1)).toBe('');
	});
});
