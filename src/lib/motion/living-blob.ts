// Living blob physics (lazy chunk, loaded after idle). Each rim point carries a spring-damped
// radial offset on top of the breathing shape from `blob.ts`: springs pull it toward a target
// (pointer bulge, press squash), neighbour tension makes disturbances travel around the rim like
// gel, and pointer motion transfers velocity (drag dents/pulls, fast moves slosh). Units: box
// fractions, seconds.

import {
	BLOB_COS,
	BLOB_POINTS,
	BLOB_SIN,
	BlobFlowEvent,
	CALM_PATH,
	CALM_RADIUS,
	MEMBRANE_GAP,
	MEMBRANE_LAG,
	REST_RADIUS,
	blobPath,
	breathing,
	limitRadius
} from './blob.ts';
import { cursorHead } from './cursor-head.ts';
import { visibleLoop } from './loop.ts';

/** Spring toward the target offset (s⁻²): ≈2.1 Hz, a slow gel. */
export const STIFFNESS = 170;
/** Velocity damping (s⁻¹): damping ratio ≈0.25, a few soft wobbles before rest. */
export const DAMPING = 6.5;
/** Neighbour coupling (s⁻²): a dent spreads to the adjacent rim instead of spiking. */
export const TENSION = 90;
/** Pointer influence: none beyond REACH from the centre, full within NEAR (box fractions). */
export const REACH = 0.95;
export const NEAR = 0.5;
/** Outward bulge of the rim facing a near pointer. */
export const BULGE = 0.05;
/** Sharpness of the facing lobe: cos(Δangle)^FACING. */
export const FACING = 4;
/** Pointer velocity → radial acceleration (moving in dents, moving away pulls). */
export const DRAG = 1.2;
/** Pointer speed → elongation along the motion (slosh). */
export const SLOSH = 0.6;
/** Pointer velocity memory (s) once events stop. */
const VELOCITY_DECAY = 0.08;
/** Pointer speed cap (box widths per second). */
const MAX_SPEED = 8;
/** Press: local dent, overall shrink, horizontal stretch; release: outward pop (box/s). */
export const PRESS_DENT = 0.035;
export const PRESS_SHRINK = 0.012;
export const PRESS_STRETCH = 0.02;
export const RELEASE_POP = 0.35;
/** Touch tap: one jiggle (box/s). */
export const TAP_KICK = 0.45;
/** Carried motion (box/s) → elongation along it, like pointer slosh but driven by the carrier. */
export const FLOW = 0.35;
/** Goo neck toward the cursor head: it holds until the head is NECK_REACH of its radii past the rim. */
export const NECK_REACH = 2.6;
/** Neck spread at contact (Varun Vachhar's metaball `v`); it thins to 0 as the neck stretches. */
const NECK_SPREAD = 0.5;
const NECK_HANDLE = 2.4;
/** Settled → calm circle (s, exponential time constant). */
export const CALM_TIME = 0.25;
/** Integration sub-step (s): stable well past the highest rim mode. */
const SUBSTEP = 0.008;
/** Below these the rim is at rest and the physics sleeps. */
const REST_OFFSET = 2e-4;
const REST_SPEED = 2e-3;

export interface BlobState {
	/** Radial spring offset and velocity per rim point. */
	offset: Float64Array;
	velocity: Float64Array;
	/** Pointer relative to the box centre (box fractions); NaN when away. */
	px: number;
	py: number;
	/** Smoothed pointer velocity (box/s) and the time of the last sample (ms). */
	vx: number;
	vy: number;
	sampledAt: number;
	pressed: boolean;
	pressX: number;
	pressY: number;
	settled: boolean;
	/** 1 alive → 0 calm circle. */
	calm: number;
	/** Velocity the carrier moves the box at (box/s), decaying like the pointer's. */
	fx: number;
	fy: number;
}

export function createBlob(settled = false): BlobState {
	return {
		offset: new Float64Array(BLOB_POINTS),
		velocity: new Float64Array(BLOB_POINTS),
		px: Number.NaN,
		py: Number.NaN,
		vx: 0,
		vy: 0,
		sampledAt: 0,
		pressed: false,
		pressX: 0,
		pressY: 0,
		settled,
		calm: 1,
		fx: 0,
		fy: 0
	};
}

/** Weight of rim point `i` facing direction (x, y): cos(Δangle)^power, 0 behind. */
function facing(i: number, x: number, y: number, power: number): number {
	const length = Math.hypot(x, y);
	if (length < 1e-6) return 0;
	const cos = (BLOB_COS[i] * x + BLOB_SIN[i] * y) / length;
	return cos > 0 ? cos ** power : 0;
}

/** 0 at REACH (or away), 1 within NEAR, smoothstep in between. */
function proximity(state: BlobState): number {
	if (Number.isNaN(state.px) || state.settled) return 0;
	const k = Math.min(1, Math.max(0, (REACH - Math.hypot(state.px, state.py)) / (REACH - NEAR)));
	return k * k * (3 - 2 * k);
}

/** Pointer moved to (x, y) box fractions from the top-left, at `time` ms. */
export function pointerAt(state: BlobState, x: number, y: number, time: number): void {
	const px = x - 0.5;
	const py = y - 0.5;
	if (!Number.isNaN(state.px) && time > state.sampledAt) {
		const dt = Math.max(0.008, (time - state.sampledAt) / 1000);
		let vx = (px - state.px) / dt;
		let vy = (py - state.py) / dt;
		const speed = Math.hypot(vx, vy);
		if (speed > MAX_SPEED) {
			vx *= MAX_SPEED / speed;
			vy *= MAX_SPEED / speed;
		}
		state.vx = (state.vx + vx) / 2;
		state.vy = (state.vy + vy) / 2;
	}
	state.px = px;
	state.py = py;
	state.sampledAt = time;
}

/** The carrier moves the box at (vx, vy) box/s: the rim sloshes along it, settled or not. */
export function flow(state: BlobState, vx: number, vy: number): void {
	state.fx = vx;
	state.fy = vy;
}

export function pointerAway(state: BlobState): void {
	state.px = Number.NaN;
	state.py = Number.NaN;
	state.vx = 0;
	state.vy = 0;
	state.pressed = false;
}

/** Mouse press at (x, y): squash until release. */
export function press(state: BlobState, x: number, y: number): void {
	if (state.settled) return;
	state.pressed = true;
	state.pressX = x - 0.5;
	state.pressY = y - 0.5;
}

/** Release: the squash springs back with an outward pop where it was dented. */
export function release(state: BlobState): void {
	if (!state.pressed) return;
	state.pressed = false;
	for (let i = 0; i < BLOB_POINTS; i++) {
		state.velocity[i] += RELEASE_POP * facing(i, state.pressX, state.pressY, 2);
	}
}

/** Touch tap at (x, y): one jiggle, dented at the tap and elongated across it. */
export function tap(state: BlobState, x: number, y: number): void {
	if (state.settled) return;
	const tx = x - 0.5;
	const ty = y - 0.5;
	const length = Math.hypot(tx, ty) || 1;
	for (let i = 0; i < BLOB_POINTS; i++) {
		const cos = (BLOB_COS[i] * tx + BLOB_SIN[i] * ty) / length;
		// cos(2Δ): squeezed along the tap axis, bulging across it, plus a dent at the tap.
		state.velocity[i] -= TAP_KICK * (2 * cos * cos - 1 + facing(i, tx, ty, 2));
	}
}

const target = new Float64Array(BLOB_POINTS);
const drive = new Float64Array(BLOB_POINTS);
const accel = new Float64Array(BLOB_POINTS);

/**
 * Advances the springs by `dt` seconds. Returns `true` while the rim is in motion or the pointer
 * is acting on it (`false` = at rest: offsets zeroed, only breathing remains).
 */
export function stepBlob(state: BlobState, dt: number): boolean {
	const { offset, velocity } = state;
	state.calm += ((state.settled ? 0 : 1) - state.calm) * (1 - Math.exp(-dt / CALM_TIME));
	const near = proximity(state);
	const speed = Math.hypot(state.vx, state.vy);
	// Near the centre the bulge has no direction: fade it in over the inner 0.2. A press dents
	// instead of bulging.
	const aim =
		near > 0 && !state.pressed ? near * Math.min(1, Math.hypot(state.px, state.py) / 0.2) : 0;
	const carried = Math.hypot(state.fx, state.fy);
	for (let i = 0; i < BLOB_POINTS; i++) {
		let goal = 0;
		let push = 0;
		if (carried > 0) {
			const along = (state.fx * BLOB_COS[i] + state.fy * BLOB_SIN[i]) / carried;
			push += FLOW * carried * (2 * along * along - 1);
		}
		if (aim > 0) goal += BULGE * aim * facing(i, state.px, state.py, FACING);
		if (near > 0 && speed > 0) {
			const radial = state.vx * BLOB_COS[i] + state.vy * BLOB_SIN[i];
			const along = radial / speed;
			push += DRAG * near * facing(i, state.px, state.py, 2) * radial;
			push += SLOSH * near * speed * (2 * along * along - 1);
		}
		if (state.pressed) {
			const squash = PRESS_STRETCH * (BLOB_COS[i] ** 2 - BLOB_SIN[i] ** 2) - PRESS_SHRINK;
			goal += squash - PRESS_DENT * facing(i, state.pressX, state.pressY, 2);
		}
		target[i] = goal;
		drive[i] = push;
	}

	const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
	const h = dt / steps;
	for (let s = 0; s < steps; s++) {
		for (let i = 0; i < BLOB_POINTS; i++) {
			const prev = offset[(i + BLOB_POINTS - 1) % BLOB_POINTS];
			const next = offset[(i + 1) % BLOB_POINTS];
			accel[i] =
				STIFFNESS * (target[i] - offset[i]) -
				DAMPING * velocity[i] +
				TENSION * (prev + next - 2 * offset[i]) +
				drive[i];
		}
		for (let i = 0; i < BLOB_POINTS; i++) {
			velocity[i] += accel[i] * h;
			offset[i] += velocity[i] * h;
		}
	}

	const decay = Math.exp(-dt / VELOCITY_DECAY);
	state.vx *= decay;
	state.vy *= decay;
	state.fx *= decay;
	state.fy *= decay;

	if (near > 0 || state.pressed || carried > REST_SPEED) return true;
	for (let i = 0; i < BLOB_POINTS; i++) {
		if (Math.abs(offset[i]) > REST_OFFSET || Math.abs(velocity[i]) > REST_SPEED) return true;
	}
	offset.fill(0);
	velocity.fill(0);
	return false;
}

/** Blob and membrane radii at time `t` (ms) for the current springs. */
export function blobRadii(
	state: BlobState,
	t: number,
	shape: Float64Array,
	membrane: Float64Array
): void {
	const { calm, offset } = state;
	const base = CALM_RADIUS + (REST_RADIUS - CALM_RADIUS) * calm;
	for (let i = 0; i < BLOB_POINTS; i++) {
		shape[i] = limitRadius(base + calm * breathing(i, t) + offset[i], calm);
		membrane[i] = base + calm * (MEMBRANE_GAP + breathing(i, t - MEMBRANE_LAG)) + 0.7 * offset[i];
	}
}

/** Radius of the blob outline toward `angle` (screen radians), between the two nearest points. */
function radiusToward(shape: ArrayLike<number>, angle: number): number {
	const n = BLOB_POINTS;
	const f = (((((angle + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n;
	const i = Math.floor(f) % n;
	const t = f - Math.floor(f);
	return shape[i] * (1 - t) + shape[(i + 1) % n] * t;
}

const fmt = (n: number) => (Math.round(n * 1e4) / 1e4).toFixed(4);

/**
 * Goo neck from the blob outline `shape` (radii around the box centre) to a circle of radius `r`
 * at (x, y), all in box fractions: the metaball connector of Varun Vachhar ("Metaballs", varun.ca),
 * whose spread thins to nothing as the head pulls away, so the strand narrows and lets go instead
 * of snapping. Empty when the head is out of reach or swallowed by the blob.
 */
export function neckPath(shape: ArrayLike<number>, x: number, y: number, r: number): string {
	const dx = x - 0.5;
	const dy = y - 0.5;
	const d = Math.hypot(dx, dy);
	if (r <= 0 || d < 1e-6) return '';
	const toward = Math.atan2(dy, dx);
	const r1 = radiusToward(shape, toward);
	const reach = r1 + r * NECK_REACH;
	if (d >= reach || d <= Math.abs(r1 - r)) return '';
	let u1 = 0;
	let u2 = 0;
	if (d < r1 + r) {
		u1 = Math.acos(Math.min(1, Math.max(-1, (r1 * r1 + d * d - r * r) / (2 * r1 * d))));
		u2 = Math.acos(Math.min(1, Math.max(-1, (r * r + d * d - r1 * r1) / (2 * r * d))));
	}
	const stretch = Math.min(1, Math.max(0, (d - (r1 + r)) / (reach - (r1 + r))));
	const v = NECK_SPREAD * (1 - stretch * stretch * (3 - 2 * stretch));
	const spread = Math.acos(Math.min(1, Math.max(-1, (r1 - r) / d)));
	const a1 = toward + u1 + (spread - u1) * v;
	const a2 = toward - u1 - (spread - u1) * v;
	const a3 = toward + Math.PI - u2 - (Math.PI - u2 - spread) * v;
	const a4 = toward - Math.PI + u2 + (Math.PI - u2 - spread) * v;
	const p1x = 0.5 + r1 * Math.cos(a1);
	const p1y = 0.5 + r1 * Math.sin(a1);
	const p2x = 0.5 + r1 * Math.cos(a2);
	const p2y = 0.5 + r1 * Math.sin(a2);
	const p3x = x + r * Math.cos(a3);
	const p3y = y + r * Math.sin(a3);
	const p4x = x + r * Math.cos(a4);
	const p4y = y + r * Math.sin(a4);
	const total = r1 + r;
	const handle =
		Math.min(v * NECK_HANDLE, Math.hypot(p3x - p1x, p3y - p1y) / total) *
		Math.min(1, (d * 2) / total);
	const h1 = r1 * handle;
	const h2 = r * handle;
	return (
		`M${fmt(p1x)} ${fmt(p1y)}` +
		`C${fmt(p1x + h1 * Math.cos(a1 - Math.PI / 2))} ${fmt(p1y + h1 * Math.sin(a1 - Math.PI / 2))} ` +
		`${fmt(p3x + h2 * Math.cos(a3 + Math.PI / 2))} ${fmt(p3y + h2 * Math.sin(a3 + Math.PI / 2))} ` +
		`${fmt(p3x)} ${fmt(p3y)}` +
		`A${fmt(r)} ${fmt(r)} 0 ${d > r1 ? 1 : 0} 0 ${fmt(p4x)} ${fmt(p4y)}` +
		`C${fmt(p4x + h2 * Math.cos(a4 - Math.PI / 2))} ${fmt(p4y + h2 * Math.sin(a4 - Math.PI / 2))} ` +
		`${fmt(p2x + h1 * Math.cos(a2 + Math.PI / 2))} ${fmt(p2y + h1 * Math.sin(a2 + Math.PI / 2))} ` +
		`${fmt(p2x)} ${fmt(p2y)}Z`
	);
}

export interface LivingBlobElements {
	/** The portrait box: pointer coordinates are measured against its rect. */
	stage: HTMLElement;
	/** Paths drawn with the blob outline (clip, backdrop, rim). */
	shapes: SVGPathElement[];
	membrane: SVGPathElement;
	/** Goo neck toward the site cursor's head (behind the photo). */
	neck: SVGPathElement;
}

export interface LivingBlob {
	setSettled(settled: boolean): void;
	stop(): void;
}

/** Breathing alone only needs ~20 fps: skip writes in between while the rim is at rest. */
const IDLE_FRAME = 50;

/**
 * Starts the blob: one visible-only rAF loop writing the paths' `d` directly, pointer listeners
 * (hover physics with a fine pointer, tap jiggle otherwise). Sleeps once settled into the circle.
 */
export function startLivingBlob(
	el: LivingBlobElements,
	options: { settled: boolean; finePointer: boolean }
): LivingBlob {
	const state = createBlob(options.settled);
	const shape = new Float64Array(BLOB_POINTS);
	const membrane = new Float64Array(BLOB_POINTS);
	let start = -1;
	let lastWrite = 0;
	let rect: DOMRect | undefined;
	let neck = '';

	const write = (shapePath: string, membranePath: string) => {
		for (const path of el.shapes) path.setAttribute('d', shapePath);
		el.membrane.setAttribute('d', membranePath);
	};
	const writeNeck = (path: string) => {
		if (path === neck) return;
		neck = path;
		el.neck.setAttribute('d', path);
		// Match the cursor head as drawn (tone mapped), not the raw accent.
		if (path && cursorHead.color) el.neck.style.fill = cursorHead.color;
	};

	/** The cursor head in box fractions while it is close enough to grow a neck, else null. */
	const headInReach = () => {
		if (state.settled || cursorHead.r <= 0) return null;
		rect ??= el.stage.getBoundingClientRect();
		if (rect.width === 0) return null;
		const x = (cursorHead.x - rect.left) / rect.width;
		const y = (cursorHead.y - rect.top) / rect.width;
		const r = cursorHead.r / rect.width;
		return Math.hypot(x - 0.5, y - 0.5) < CALM_RADIUS + r * NECK_REACH ? { x, y, r } : null;
	};

	const loop = visibleLoop(el.stage, (now, delta) => {
		if (start < 0) start = now;
		const moving = stepBlob(state, delta / 1000);
		if (state.settled && state.calm < 1e-3 && !moving) {
			state.calm = 0;
			write(CALM_PATH, CALM_PATH);
			writeNeck('');
			return false;
		}
		const head = headInReach();
		if (moving || head || state.settled || now - lastWrite >= IDLE_FRAME) {
			lastWrite = now;
			blobRadii(state, now - start, shape, membrane);
			write(blobPath(shape), blobPath(membrane));
			writeNeck(head ? neckPath(shape, head.x, head.y, head.r) : '');
		}
		return true;
	});

	/** Pointer position in box fractions (the rect is cached until scroll/resize). */
	const locate = (event: PointerEvent) => {
		rect ??= el.stage.getBoundingClientRect();
		return {
			x: (event.clientX - rect.left) / rect.width,
			y: (event.clientY - rect.top) / rect.height
		};
	};
	const invalidate = () => {
		rect = undefined;
	};
	const onMove = (event: PointerEvent) => {
		if (state.settled || event.pointerType === 'touch') return;
		const { x, y } = locate(event);
		pointerAt(state, x, y, event.timeStamp);
	};
	const onAway = () => pointerAway(state);
	const onDown = (event: PointerEvent) => {
		const { x, y } = locate(event);
		if (options.finePointer && event.pointerType === 'mouse') {
			if (event.button === 0) press(state, x, y);
		} else tap(state, x, y);
	};
	const onUp = () => release(state);
	const onFlow = (event: Event) => {
		if (!(event instanceof BlobFlowEvent)) return;
		flow(state, event.vx, event.vy);
		loop.wake();
	};

	const resized = new ResizeObserver(invalidate);
	resized.observe(el.stage);
	window.addEventListener('scroll', invalidate, { passive: true, capture: true });
	window.addEventListener('resize', invalidate, { passive: true });
	el.stage.addEventListener('pointerdown', onDown);
	el.stage.addEventListener('blobflow', onFlow);
	window.addEventListener('pointerup', onUp);
	window.addEventListener('pointercancel', onUp);
	if (options.finePointer) {
		window.addEventListener('pointermove', onMove, { passive: true });
		document.documentElement.addEventListener('pointerleave', onAway);
	}
	el.stage.dataset.blob = 'live';

	return {
		setSettled(settled) {
			if (settled === state.settled) return;
			state.settled = settled;
			if (settled) pointerAway(state);
			loop.wake();
		},
		stop() {
			loop.stop();
			resized.disconnect();
			window.removeEventListener('scroll', invalidate, { capture: true });
			window.removeEventListener('resize', invalidate);
			el.stage.removeEventListener('pointerdown', onDown);
			el.stage.removeEventListener('blobflow', onFlow);
			el.neck.setAttribute('d', '');
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
			window.removeEventListener('pointermove', onMove);
			document.documentElement.removeEventListener('pointerleave', onAway);
			delete el.stage.dataset.blob;
		}
	};
}
