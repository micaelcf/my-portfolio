// Goo targets: elements marked `data-goo` that the site blob cursor's liquid reaches for and flows
// behind. `data-goo` (or `"fill"`) is a solid rounded box (buttons, chips): the goo merges into its
// edge and never paints over it. `"ring"` is only its outline (cards): the blob still shows over
// the card's content and, from inside, bridges to the border it lights up on hover. `"blob"` is the
// living blob portrait: its physics reports the exact outline of the photo (`polar` radii), a
// circle filling its box until then. A `strokes` shape is a union of round-capped segments (the
// liquid error-page digits). Shapes are in viewport px.
//
// The goo never conjures mass on the target: the attached target carries its attach strength as
// `--goo` (0..1) in its inline style, so its own border or rim can turn into the liquid as the
// bridge forms, and the bridge grows out of colour that is already there.

export const GOO_SELECTOR = '[data-goo]';
/** Targets the shader carves at once (the attached one plus its neighbours). */
export const GOO_MAX = 8;
/** Most points a polar outline may have (one polar target per frame). */
export const GOO_POLAR = 16;
/** Most segments a strokes shape may have (one strokes target per frame). */
export const GOO_SEGS = 96;
/** Smooth-union width, in head radii: the goo bridges a gap up to half of it. */
export const GOO_BLEND = 1.6;
/** The goo reaches for a target once the head's edge is this many head radii from it. */
export const GOO_ATTACH = 1;
/**
 * Targets are looked for this many base head radii around the pointer: the head may rest a swollen
 * radius away from it (a top-left hotspot) and reach two more.
 */
export const GOO_REACH = 4.5;
/** Attach / let go time constants (s). */
export const GOO_RISE = 0.12;
export const GOO_FALL = 0.2;
/** Half width of a ring target's outline (px), inside its outer edge like a 1 px border. */
const RING_HALF = 0.5;

export interface GooShape {
	/** Centre. */
	x: number;
	y: number;
	/** Half width and height (0 and 0 with `corner` = radius for a circle). */
	hx: number;
	hy: number;
	corner: number;
	/** Only the outline counts. */
	ring: boolean;
	/**
	 * Exact outline as radii (px) around the centre, evenly spaced, point 0 at the top, clockwise on
	 * screen (the living blob's membrane). Overrides the box.
	 */
	polar?: ArrayLike<number>;
	/**
	 * Exact outline as the union of capsules: segments as (ax, ay, bx, by) quadruples and one
	 * radius. Overrides the box, which still bounds it.
	 */
	strokes?: { segments: ArrayLike<number>; radius: number };
}

type GooProvider = () => GooShape | null;

const providers = new WeakMap<Element, GooProvider>();
const corners = new WeakMap<Element, string>();

/** Lets `element` report its own live shape (the living blob's rim); returns the unregister. */
export function provideGooShape(element: Element, provider: GooProvider): () => void {
	providers.set(element, provider);
	return () => {
		if (providers.get(element) === provider) providers.delete(element);
	};
}

/** Corner radius (px) from the computed `border-top-left-radius`, read once per element. */
function cornerOf(element: Element, width: number, height: number): number {
	let css = corners.get(element);
	if (css === undefined) {
		css = getComputedStyle(element).borderTopLeftRadius;
		corners.set(element, css);
	}
	const value = Number.parseFloat(css) || 0;
	const px = css.endsWith('%') ? (value / 100) * Math.min(width, height) : value;
	return Math.min(px, width / 2, height / 2);
}

/** The live shape of a goo target, or null while it has no box. */
export function gooShape(
	element: Element,
	rect = element.getBoundingClientRect()
): GooShape | null {
	const provider = providers.get(element);
	if (provider) return provider();
	if (rect.width === 0 || rect.height === 0) return null;
	const kind = element instanceof HTMLElement ? element.dataset.goo : undefined;
	const hx = rect.width / 2;
	const hy = rect.height / 2;
	const x = rect.left + hx;
	const y = rect.top + hy;
	if (kind === 'blob') return { x, y, hx: 0, hy: 0, corner: Math.min(hx, hy), ring: false };
	return {
		x,
		y,
		hx,
		hy,
		corner: cornerOf(element, rect.width, rect.height),
		ring: kind === 'ring'
	};
}

/** Radius of a polar outline toward `angle` (screen radians from +x), linear between points. */
export function polarRadius(radii: ArrayLike<number>, angle: number): number {
	const n = radii.length;
	const f = (((((angle + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n;
	const i = Math.floor(f) % n;
	const t = f - Math.floor(f);
	return radii[i] * (1 - t) + radii[(i + 1) % n] * t;
}

/** Signed distance (px) from (x, y) to the filled shape's edge, ignoring `ring` (negative inside). */
function edgeDistance(shape: GooShape, x: number, y: number): number {
	if (shape.strokes) {
		const { segments, radius } = shape.strokes;
		let nearest = Infinity;
		for (let i = 0; i + 3 < segments.length; i += 4) {
			const ax = segments[i];
			const ay = segments[i + 1];
			const bx = segments[i + 2] - ax;
			const by = segments[i + 3] - ay;
			const length = bx * bx + by * by;
			const t = length > 0 ? Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / length)) : 0;
			nearest = Math.min(nearest, Math.hypot(x - ax - bx * t, y - ay - by * t));
		}
		return nearest - radius;
	}
	if (shape.polar) {
		const dx = x - shape.x;
		const dy = y - shape.y;
		return Math.hypot(dx, dy) - polarRadius(shape.polar, Math.atan2(dy, dx));
	}
	const qx = Math.abs(x - shape.x) - Math.max(shape.hx - shape.corner, 0);
	const qy = Math.abs(y - shape.y) - Math.max(shape.hy - shape.corner, 0);
	return (
		Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - shape.corner
	);
}

/**
 * Signed distance (px) from (x, y) to what the goo treats as the target: the shape (negative
 * inside), or for a ring its 1 px outline. The same field the cursor's shader uses.
 */
export function gooDistance(shape: GooShape, x: number, y: number): number {
	const edge = edgeDistance(shape, x, y);
	return shape.ring ? Math.abs(edge + RING_HALF) - RING_HALF : edge;
}

export interface GooCandidate<T = Element> {
	element: T;
	shape: GooShape;
	/** `gooDistance` from the head's centre. */
	distance: number;
	/** The pointer is inside the shape's box (for a ring: on the card). */
	inside: boolean;
}

/**
 * Builds a candidate for a target seen by a head centred on (x, y) with the pointer at (px, py)
 * (the head's centre too unless the cursor's hotspot is off-centre).
 */
export function gooCandidate<T>(
	element: T,
	shape: GooShape,
	x: number,
	y: number,
	px = x,
	py = y
): GooCandidate<T> {
	return {
		element,
		shape,
		distance: gooDistance(shape, x, y),
		inside: edgeDistance(shape, px, py) < 0
	};
}

/**
 * The target the goo attaches to: the smallest solid target under the pointer, else the nearest
 * one whose edge is within `GOO_ATTACH` head radii of the head's edge. A ring (a card) only counts
 * with the pointer on the card, and there the card's own solid targets in reach (its chips) come
 * first, before its border and anything off the card. Null when none qualifies.
 */
export function pickGooTarget<T>(candidates: GooCandidate<T>[], headRadius: number): T | null {
	const reach = headRadius * (1 + GOO_ATTACH);
	let under: GooCandidate<T> | null = null;
	let underArea = Infinity;
	let near: GooCandidate<T> | null = null;
	let card: GooCandidate<T> | null = null;
	let cardArea = Infinity;
	for (const candidate of candidates) {
		const { shape, distance, inside } = candidate;
		const area = Math.max(shape.hx, shape.corner) * Math.max(shape.hy, shape.corner);
		if (shape.ring) {
			if (inside && area < cardArea) {
				card = candidate;
				cardArea = area;
			}
		} else if (inside) {
			if (area < underArea) {
				under = candidate;
				underArea = area;
			}
		} else if (distance < reach && (!near || distance < near.distance)) {
			near = candidate;
		}
	}
	if (under) return under.element;
	if (!card) return near?.element ?? null;
	let own: GooCandidate<T> | null = null;
	for (const candidate of candidates) {
		const { shape, distance } = candidate;
		if (shape.ring || distance >= reach || (own && distance >= own.distance)) continue;
		if (edgeDistance(card.shape, shape.x, shape.y) < 0) own = candidate;
	}
	if (own) return own.element;
	if (card.distance < reach && (!near || card.distance < near.distance)) return card.element;
	return near?.element ?? null;
}

export interface GooSlot {
	shape: GooShape;
	/** Attach strength: 0 only carves the target, 1 bridges to it fully. */
	strength: number;
}

/**
 * Which targets the cursor's goo sees, frame to frame: finds the targets near the pointer,
 * attaches to the one `pickGooTarget` chooses (the others fade out) and lists this frame's
 * `slots` for the shader, the attached first. A page can hold hundreds of targets (every chip),
 * so an IntersectionObserver keeps the set on screen and a scan only reads those boxes.
 */
export class GooTracker {
	readonly slots: GooSlot[] = [];
	#attached = new Map<Element, number>();
	#nearby: Element[] = [];
	#onScreen = new Set<Element>();
	#watched = new WeakSet<Element>();
	#observer: IntersectionObserver | null = null;
	#changed: () => void;

	/** `changed` runs when targets enter or leave the screen: the next scan may find others. */
	constructor(changed: () => void) {
		this.#changed = changed;
	}

	/** Writes `--goo` on the target (removed at 0). */
	static #publish(element: Element, strength: number): void {
		if (!(element instanceof HTMLElement || element instanceof SVGElement)) return;
		if (strength > 0) element.style.setProperty('--goo', strength.toFixed(3));
		else element.style.removeProperty('--goo');
	}

	/** Finds the on-screen `selector` targets whose box comes within `reach` px of (x, y). */
	scan(selector: string, x: number, y: number, reach: number): void {
		const observer = (this.#observer ??= new IntersectionObserver((entries, self) => {
			for (const { target, isIntersecting } of entries) {
				if (isIntersecting) this.#onScreen.add(target);
				else this.#onScreen.delete(target);
				if (target.isConnected) continue;
				this.#watched.delete(target);
				self.unobserve(target);
			}
			this.#changed();
		}));
		for (const element of document.querySelectorAll(selector)) {
			if (this.#watched.has(element)) continue;
			this.#watched.add(element);
			observer.observe(element);
		}
		const found: Element[] = [];
		for (const element of this.#onScreen) {
			if (!element.isConnected || !element.matches(selector)) {
				this.#onScreen.delete(element);
				this.#watched.delete(element);
				observer.unobserve(element);
				continue;
			}
			const rect = element.getBoundingClientRect();
			const dx = Math.max(rect.left - x, 0, x - rect.right);
			const dy = Math.max(rect.top - y, 0, y - rect.bottom);
			if (dx * dx + dy * dy <= reach * reach && rect.width > 0 && rect.height > 0) {
				found.push(element);
			}
		}
		this.#nearby = found;
	}

	/** The pointer left: nothing is nearby any more (attached targets let go). */
	forget(): void {
		this.#nearby = [];
	}

	/**
	 * Re-reads the live shapes for a head of radius `head` (0 while hidden) centred on (x, y), with
	 * the pointer at (px, py), and advances the attach strengths by `dt` seconds. Returns how much
	 * the strengths moved.
	 */
	update(px: number, py: number, x: number, y: number, head: number, dt: number): number {
		const attached = this.#attached;
		const candidates: GooCandidate[] = [];
		for (const element of new Set([...this.#nearby, ...attached.keys()])) {
			if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
				attached.delete(element);
				GooTracker.#publish(element, 0);
				continue;
			}
			const shape = gooShape(element);
			if (shape) candidates.push(gooCandidate(element, shape, x, y, px, py));
		}
		const chosen = head >= 0.5 ? pickGooTarget(candidates, head) : null;
		let moved = 0;
		for (const { element } of candidates) {
			const was = attached.get(element) ?? 0;
			const goal = element === chosen ? 1 : 0;
			let strength = goal + (was - goal) * Math.exp(-dt / (goal > was ? GOO_RISE : GOO_FALL));
			if (Math.abs(strength - goal) < 0.01) strength = goal;
			if (strength > 0) attached.set(element, strength);
			else attached.delete(element);
			if (strength !== was) GooTracker.#publish(element, strength);
			moved += Math.abs(strength - was);
		}
		candidates.sort(
			(a, b) =>
				(attached.get(b.element) ?? 0) - (attached.get(a.element) ?? 0) || a.distance - b.distance
		);
		this.slots.length = 0;
		for (const { element, shape } of candidates) {
			const strength = attached.get(element) ?? 0;
			// An unattached ring changes nothing (the goo may cover a card's border).
			if (shape.ring && strength === 0) continue;
			this.slots.push({ shape, strength });
			if (this.slots.length === GOO_MAX) break;
		}
		return moved;
	}

	clear(): void {
		for (const element of this.#attached.keys()) GooTracker.#publish(element, 0);
		this.slots.length = 0;
		this.#nearby = [];
		this.#attached.clear();
		if (!this.#observer) return;
		this.#observer.disconnect();
		this.#observer = null;
		this.#onScreen.clear();
		this.#watched = new WeakSet();
	}
}
