// Liquid digits: each digit is a thick, round-capped stroke along a polyline (the glyph's
// centreline), drawn through an SVG goo filter together with a few droplets that drift through the
// glyphs and merge with them. Every point breathes and springs toward a near pointer, so a digit
// reaches for the cursor; a press or tap splashes the points out. The deformed strokes are reported
// to the site blob cursor as a goo target (`strokes`), so its liquid bridges into the digits.
// Units: the SVG user space (a digit cell is DIGIT_ADVANCE wide, 100 tall).

import { provideGooShape } from './goo-targets.ts';
import { visibleLoop } from './loop.ts';

/** Stroke width of a glyph (user units). */
export const STROKE = 19;
/** Horizontal advance per digit and padding around the row (room for wobble and droplets). */
export const DIGIT_ADVANCE = 76;
export const PAD = 22;
export const HEIGHT = 100;

/** Ellipse centreline as a closed polyline. */
function ellipse(cx: number, cy: number, rx: number, ry: number, n = 20): [number, number][] {
	const points: [number, number][] = [];
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * Math.PI * 2 - Math.PI / 2;
		points.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
	}
	return points;
}

/** Centreline polylines of each digit in a 60 × 100 cell. */
const GLYPHS: Record<string, [number, number][][]> = {
	'0': [ellipse(30, 50, 20, 37)],
	'1': [
		[
			[16, 26],
			[32, 13],
			[32, 87]
		]
	],
	'2': [
		[
			[11, 31],
			[16, 18],
			[30, 13],
			[44, 18],
			[49, 31],
			[44, 47],
			[11, 87],
			[51, 87]
		]
	],
	'3': [
		[
			[12, 21],
			[30, 13],
			[46, 21],
			[46, 38],
			[30, 47],
			[48, 57],
			[49, 74],
			[31, 87],
			[11, 80]
		]
	],
	'4': [
		[
			[40, 87],
			[40, 13],
			[9, 63],
			[54, 63]
		]
	],
	'5': [
		[
			[49, 13],
			[17, 13],
			[14, 46],
			[32, 41],
			[48, 51],
			[50, 70],
			[36, 86],
			[12, 81]
		]
	],
	'6': [
		[
			[46, 16],
			[28, 13],
			[14, 32],
			[12, 62],
			[20, 83],
			[36, 87],
			[48, 73],
			[46, 56],
			[30, 49],
			[14, 60]
		]
	],
	'7': [
		[
			[10, 13],
			[52, 13],
			[24, 87]
		]
	],
	'8': [ellipse(30, 31, 16, 18, 16), ellipse(30, 68, 20, 19, 18)],
	'9': [
		[
			[14, 84],
			[32, 87],
			[46, 66],
			[48, 38],
			[40, 17],
			[24, 13],
			[12, 27],
			[14, 44],
			[30, 51],
			[46, 40]
		]
	]
};

/** The text's glyph polylines laid out in a row, in user units (characters without a glyph skip). */
export function layoutDigits(text: string): [number, number][][] {
	const lines: [number, number][][] = [];
	text.split('').forEach((char, i) => {
		const x0 = PAD + i * DIGIT_ADVANCE;
		for (const line of GLYPHS[char] ?? []) {
			lines.push(line.map(([x, y]) => [x0 + x, PAD + y]));
		}
	});
	return lines;
}

/** SVG viewBox width for `count` digits. */
export function viewWidth(count: number): number {
	return PAD * 2 + count * DIGIT_ADVANCE - 6;
}

/** Smooth-cornered path through a polyline (straight runs; round joins come from the stroke). */
export function polylinePath(points: ArrayLike<number>, from: number, to: number): string {
	let d = '';
	for (let i = from; i < to; i += 2) {
		d += `${i === from ? 'M' : 'L'}${points[i].toFixed(2)} ${points[i + 1].toFixed(2)}`;
	}
	return d;
}

/** Breathing amplitude (units) and speed (rad/ms). */
const WOBBLE = 1.6;
const WOBBLE_SPEED = 0.0016;
/** Pointer pull: full within NEAR, none past REACH (units); the strongest pull in units. */
const REACH = 70;
const PULL = 11;
/** Point spring (s⁻²) and damping (s⁻¹): a soft gel with a couple of wobbles. */
const STIFFNESS = 160;
const DAMPING = 9;
/** A press or tap kicks nearby points outward (units/s). */
const SPLASH = 140;
/** Droplets drifting through the row. */
const DROPLETS = 6;

export interface GooDigitsElements {
	svg: SVGSVGElement;
	/** One path per polyline, in `layoutDigits` order. */
	paths: SVGPathElement[];
	droplets: SVGCircleElement[];
}

export interface GooDigits {
	stop(): void;
}

/** Number of droplet circles the markup renders. */
export const DROPLET_COUNT = DROPLETS;

/** Starts the liquid digits for `text` on the rendered elements. */
export function startGooDigits(text: string, el: GooDigitsElements): GooDigits {
	const lines = layoutDigits(text);
	const width = viewWidth(text.length);
	const base = lines.map((line) => Float64Array.from(line.flat()));
	const pos = base.map((line) => Float64Array.from(line));
	const vel = base.map((line) => new Float64Array(line.length));
	const phase = base.map((line) => Float64Array.from(line, (_, i) => i * 1.7 + line[0] * 0.05));
	const seeds = Array.from({ length: DROPLETS }, (_, i) => ({
		ax: 0.35 + 0.15 * Math.sin(i * 2.1),
		ay: 0.6 + 0.25 * Math.cos(i * 1.3),
		sx: 0.00011 + i * 0.000017,
		sy: 0.00017 + i * 0.000013,
		o: i * 1.9,
		r: 3.2 + (i % 3) * 1.4
	}));
	let pointer: { x: number; y: number } | null = null;
	let rect: DOMRect | undefined;
	const segments = new Float64Array(base.reduce((n, line) => n + line.length - 2, 0) * 2);

	/** Viewport px → user units. */
	const toUnits = (clientX: number, clientY: number) => {
		rect ??= el.svg.getBoundingClientRect();
		const scale = width / rect.width;
		return { x: (clientX - rect.left) * scale, y: (clientY - rect.top) * scale };
	};

	const loop = visibleLoop(el.svg, (now, delta) => {
		const dt = Math.min(delta, 34) / 1000;
		const steps = Math.ceil(dt / 0.008);
		const h = dt / steps;
		for (let l = 0; l < base.length; l++) {
			const b = base[l];
			const p = pos[l];
			const v = vel[l];
			const ph = phase[l];
			for (let i = 0; i < b.length; i += 2) {
				let tx = b[i] + Math.sin(now * WOBBLE_SPEED + ph[i]) * WOBBLE;
				let ty = b[i + 1] + Math.cos(now * WOBBLE_SPEED * 0.8 + ph[i + 1]) * WOBBLE;
				if (pointer) {
					const dx = pointer.x - b[i];
					const dy = pointer.y - b[i + 1];
					const d = Math.hypot(dx, dy);
					if (d < REACH && d > 0.01) {
						const pull = PULL * (1 - d / REACH) ** 2;
						tx += (dx / d) * Math.min(pull, d);
						ty += (dy / d) * Math.min(pull, d);
					}
				}
				for (let s = 0; s < steps; s++) {
					v[i] += ((tx - p[i]) * STIFFNESS - v[i] * DAMPING) * h;
					v[i + 1] += ((ty - p[i + 1]) * STIFFNESS - v[i + 1] * DAMPING) * h;
					p[i] += v[i] * h;
					p[i + 1] += v[i + 1] * h;
				}
			}
			el.paths[l]?.setAttribute('d', polylinePath(p, 0, p.length));
		}
		seeds.forEach((seed, i) => {
			const circle = el.droplets[i];
			if (!circle) return;
			const cx = width / 2 + Math.sin(now * seed.sx + seed.o) * width * seed.ax;
			const cy = PAD + HEIGHT / 2 + Math.sin(now * seed.sy + seed.o * 1.7) * HEIGHT * seed.ay * 0.6;
			circle.setAttribute('cx', cx.toFixed(2));
			circle.setAttribute('cy', cy.toFixed(2));
			circle.setAttribute('r', seed.r.toFixed(2));
		});
		return true;
	});

	const splash = (clientX: number, clientY: number) => {
		const at = toUnits(clientX, clientY);
		for (let l = 0; l < pos.length; l++) {
			const p = pos[l];
			const v = vel[l];
			for (let i = 0; i < p.length; i += 2) {
				const dx = p[i] - at.x;
				const dy = p[i + 1] - at.y;
				const d = Math.hypot(dx, dy);
				if (d >= REACH || d < 0.01) continue;
				const kick = SPLASH * (1 - d / REACH);
				v[i] += (dx / d) * kick;
				v[i + 1] += (dy / d) * kick;
			}
		}
	};

	const onMove = (event: PointerEvent) => {
		if (event.pointerType === 'touch') return;
		pointer = toUnits(event.clientX, event.clientY);
	};
	const onAway = () => {
		pointer = null;
	};
	const onDown = (event: PointerEvent) => splash(event.clientX, event.clientY);
	const invalidate = () => {
		rect = undefined;
	};

	// The deformed strokes, in viewport px, for the site cursor's goo (bridge + carve). The radius
	// sits a little inside the goo-filtered edge, so the liquid always meets accent, never page.
	const unprovide = provideGooShape(el.svg, () => {
		const box = el.svg.getBoundingClientRect();
		if (box.width === 0) return null;
		const scale = box.width / width;
		let n = 0;
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const p of pos) {
			for (let i = 0; i + 3 < p.length; i += 2) {
				const ax = box.left + p[i] * scale;
				const ay = box.top + p[i + 1] * scale;
				const bx = box.left + p[i + 2] * scale;
				const by = box.top + p[i + 3] * scale;
				segments[n++] = ax;
				segments[n++] = ay;
				segments[n++] = bx;
				segments[n++] = by;
				minX = Math.min(minX, ax, bx);
				maxX = Math.max(maxX, ax, bx);
				minY = Math.min(minY, ay, by);
				maxY = Math.max(maxY, ay, by);
			}
		}
		const radius = Math.max((STROKE / 2) * scale - 2, 1);
		return {
			x: (minX + maxX) / 2,
			y: (minY + maxY) / 2,
			hx: (maxX - minX) / 2 + radius,
			hy: (maxY - minY) / 2 + radius,
			corner: radius,
			ring: false,
			strokes: { segments: segments.subarray(0, n), radius }
		};
	});

	const resized = new ResizeObserver(invalidate);
	resized.observe(el.svg);
	window.addEventListener('scroll', invalidate, { passive: true, capture: true });
	window.addEventListener('resize', invalidate, { passive: true });
	window.addEventListener('pointermove', onMove, { passive: true });
	document.documentElement.addEventListener('pointerleave', onAway);
	el.svg.addEventListener('pointerdown', onDown);
	// A goo target only while live: until then the cursor would carve the whole box.
	el.svg.dataset.goo = 'strokes';
	el.svg.dataset.gooDigits = 'live';

	return {
		stop() {
			loop.stop();
			unprovide();
			resized.disconnect();
			window.removeEventListener('scroll', invalidate, { capture: true });
			window.removeEventListener('resize', invalidate);
			window.removeEventListener('pointermove', onMove);
			document.documentElement.removeEventListener('pointerleave', onAway);
			el.svg.removeEventListener('pointerdown', onDown);
			delete el.svg.dataset.goo;
			delete el.svg.dataset.gooDigits;
		}
	};
}
