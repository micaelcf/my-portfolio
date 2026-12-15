// Living blob geometry (shared by the server-rendered static shape and the lazy physics chunk).
// Coordinates are fractions of the portrait box (`clipPathUnits="objectBoundingBox"`), centred on
// (0.5, 0.5). The rest shape is a circle whose radii ride slow travelling waves around the rim, so
// neighbouring points move together (organic breathing, never jitter).

/** Radial control points around the rim. */
export const BLOB_POINTS = 14;
/** Mean radius of the living blob. */
export const REST_RADIUS = 0.44;
/** Radius of the calm, settled (docked) circle: fills the box. */
export const CALM_RADIUS = 0.5;
/** Hard ceiling: the photo is clipped by its own box, so the frame never outgrows it. */
const MAX_RADIUS = 0.5;
/** Radius from which growth is compressed (tanh) toward MAX_RADIUS while alive. */
const SOFT_KNEE = 0.475;
const MIN_RADIUS = 0.3;
/** The outer membrane sits this far outside the blob… */
export const MEMBRANE_GAP = 0.045;
/** …and breathes this many ms behind it. */
export const MEMBRANE_LAG = 1400;

/** Travelling waves: `m` lobes around the rim, amplitude `a`, angular speed `w` (rad/ms). */
const WAVES = [
	{ m: 2, a: 0.016, w: 0.00029, p: 0.3 },
	{ m: 3, a: 0.011, w: -0.00041, p: 1.9 },
	{ m: 4, a: 0.0055, w: 0.00063, p: 4.1 },
	{ m: 5, a: 0.003, w: -0.00083, p: 2.6 }
] as const;
/** Whole-body breathing (≈15 s period). */
const BREATH_AMPLITUDE = 0.006;
const BREATH_SPEED = 0.00042;

/** Angle of point `i` (point 0 at the top, clockwise in screen space). */
export const BLOB_COS = new Float64Array(BLOB_POINTS);
export const BLOB_SIN = new Float64Array(BLOB_POINTS);
const ANGLES = new Float64Array(BLOB_POINTS);
for (let i = 0; i < BLOB_POINTS; i++) {
	const angle = -Math.PI / 2 + (i / BLOB_POINTS) * Math.PI * 2;
	ANGLES[i] = angle;
	BLOB_COS[i] = Math.cos(angle);
	BLOB_SIN[i] = Math.sin(angle);
}

/**
 * Dispatched on a living blob's stage by whatever carries it (the portrait dock): the box's own
 * velocity in box widths per second, so the rim sloshes along the motion like gel.
 */
export class BlobFlowEvent extends Event {
	readonly vx: number;
	readonly vy: number;

	constructor(vx: number, vy: number) {
		super('blobflow');
		this.vx = vx;
		this.vy = vy;
	}
}

/** Organic radial offset of point `i` at time `t` (ms). */
export function breathing(i: number, t: number): number {
	let offset = BREATH_AMPLITUDE * Math.sin(BREATH_SPEED * t);
	for (const wave of WAVES) offset += wave.a * Math.sin(wave.m * ANGLES[i] + wave.w * t + wave.p);
	return offset;
}

/**
 * Final radius for a raw one: growth past the knee is compressed so the blob approaches the box
 * edge smoothly instead of flattening on it. `calm` (1 alive → 0 settled) moves the knee up to
 * the ceiling so the calm circle keeps its exact radius.
 */
export function limitRadius(radius: number, calm: number): number {
	const knee = MAX_RADIUS - (MAX_RADIUS - SOFT_KNEE) * calm;
	const room = MAX_RADIUS - knee;
	if (radius <= knee) return Math.max(MIN_RADIUS, radius);
	if (room < 1e-6) return MAX_RADIUS;
	return knee + room * Math.tanh((radius - knee) / room);
}

/** Fixed 4 decimals (0.04 px on a 400 px portrait); rounding first keeps "-0.0000" out. */
const fmt = (n: number) => (Math.round(n * 1e4) / 1e4).toFixed(4);

const xs = new Float64Array(BLOB_POINTS);
const ys = new Float64Array(BLOB_POINTS);

/** Smooth closed path through the `BLOB_POINTS` radii (closed Catmull-Rom as cubic Béziers). */
export function blobPath(radii: ArrayLike<number>): string {
	const n = BLOB_POINTS;
	for (let i = 0; i < n; i++) {
		xs[i] = 0.5 + radii[i] * BLOB_COS[i];
		ys[i] = 0.5 + radii[i] * BLOB_SIN[i];
	}
	let d = `M${fmt(xs[0])} ${fmt(ys[0])}`;
	for (let i = 0; i < n; i++) {
		const prev = (i + n - 1) % n;
		const next = (i + 1) % n;
		const after = (i + 2) % n;
		const c1x = xs[i] + (xs[next] - xs[prev]) / 6;
		const c1y = ys[i] + (ys[next] - ys[prev]) / 6;
		const c2x = xs[next] - (xs[after] - xs[i]) / 6;
		const c2y = ys[next] - (ys[after] - ys[i]) / 6;
		d += `C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(xs[next])} ${fmt(ys[next])}`;
	}
	return `${d}Z`;
}

const restShape = new Float64Array(BLOB_POINTS);
const restMembrane = new Float64Array(BLOB_POINTS);
for (let i = 0; i < BLOB_POINTS; i++) {
	restShape[i] = limitRadius(REST_RADIUS + breathing(i, 0), 1);
	// The membrane may extend past the box: it is never a clip.
	restMembrane[i] = REST_RADIUS + MEMBRANE_GAP + breathing(i, -MEMBRANE_LAG);
}

/** The blob at t = 0: server-rendered, the first frame of the live blob, and the reduced-motion shape. */
export const REST_PATH = blobPath(restShape);
/** The membrane at t = 0. */
export const REST_MEMBRANE_PATH = blobPath(restMembrane);
/** The calm circle (settled / docked). */
export const CALM_PATH = blobPath(new Float64Array(BLOB_POINTS).fill(CALM_RADIUS));
