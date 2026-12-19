// Portrait + name dock (RF-050, motion.md "Dock"). Loaded as its own chunk after idle; not started
// under reduced motion (the portrait then stays in the hero and the left column shows its static
// avatar and name from the start).
//
// Scroll sets a target progress (0 = hero, 1 = docked); springs chase it, so the flight follows the
// scroll's speed: a flick lags, overshoots a little and settles, a slow scroll glides. The portrait
// flies first and each letter of the hero name follows on its own spring, staggered, onto the
// matching letter of the left column's name. Everything moves with transforms computed from live
// rects (the empty slots, the letters minus the translate we gave them), read every frame, so it lands
// exactly at any width and whatever moved the name since the start (a client-side locale switch
// re-wraps the greeting around it without touching the name's own nodes) and never shifts layout.
// On landing each element hands over to its static twin in the left column (the docked avatar, the
// aside letters), which is sticky: no transform has to chase the scroll after that, so nothing
// trembles. The portrait reports its velocity to its living blob, which sloshes like gel in flight.

import { BlobFlowEvent } from '#lib/motion/blob.ts';

export interface DockElements {
	/** Hero section: its height sets the scroll distance of the flight. */
	hero: HTMLElement;
	heroSlot: HTMLElement;
	dockSlot: HTMLElement;
	portrait: HTMLElement;
	/** The hero name: its `.letter` spans fly. */
	heroName: HTMLElement;
	/** The left column's name: its `[data-aside-letter]` spans are the landing spots, in order. */
	asideName: HTMLElement;
}

export interface DockState {
	/** The portrait is past halfway: its blob settles into the calm circle. */
	settled: boolean;
	/** Anything is away from the hero (pause the hero's letter spring). */
	flying: boolean;
}

/** Fraction of the hero height scrolled over which the flight completes. */
export const TRAVEL = 0.7;
/** Progress delay between consecutive letters. */
export const STAGGER = 0.03;
/** Spring toward the scroll target (s⁻²) and its damping (s⁻¹): ζ ≈ 0.8, one soft overshoot. */
export const STIFFNESS = 140;
export const DAMPING = 19;
const SUBSTEP = 1 / 240;
/** Below these a spring is at rest on its target. */
const REST = 1e-3;
const REST_SPEED = 1e-2;

/** Scroll target, 0 (hero) to 1 (docked), for the current scroll position. */
export function dockTarget(scrollY: number, heroHeight: number): number {
	return Math.min(1, Math.max(0, scrollY / Math.max(1, heroHeight * TRAVEL)));
}

/** Target of letter `index` of `count`: the first leaves with the portrait, the last arrives at 1. */
export function letterTarget(target: number, index: number, count: number): number {
	if (count <= 1) return target;
	const stagger = Math.min(STAGGER, 0.5 / (count - 1));
	return Math.min(1, Math.max(0, (target - index * stagger) / (1 - stagger * (count - 1))));
}

export interface Spring {
	x: number;
	v: number;
}

/** Advances `spring` toward `target` by `dt` s; returns `true` while it is still moving. */
export function stepSpring(spring: Spring, target: number, dt: number): boolean {
	const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
	const h = dt / steps;
	for (let k = 0; k < steps; k++) {
		spring.v += (STIFFNESS * (target - spring.x) - DAMPING * spring.v) * h;
		spring.x += spring.v * h;
	}
	if (Math.abs(target - spring.x) < REST && Math.abs(spring.v) < REST_SPEED) {
		spring.x = target;
		spring.v = 0;
		return false;
	}
	return true;
}

interface Letter {
	el: HTMLElement;
	twin: HTMLElement;
	spring: Spring;
	/** The `translate` last written on `el` (px). */
	dx: number;
	dy: number;
}

/**
 * Starts the controller (passive listeners; a rAF loop only while a spring moves). `onState` is
 * called whenever `settled`/`flying` change. Returns a stop function that restores everything.
 */
export function startDock(el: DockElements, onState: (state: DockState) => void): () => void {
	const portraitSpring: Spring = { x: 0, v: 0 };
	let letters: Letter[] = [];
	let fontScale = 1;
	let frame = 0;
	let last = 0;
	let measured = false;
	let reported: DockState = { settled: false, flying: false };
	let alive = true;
	const blob = el.portrait.querySelector<HTMLElement>('.living-blob');

	const clearLetter = (letter: HTMLElement) => {
		letter.style.translate = '';
		letter.style.scale = '';
		letter.style.visibility = '';
	};

	const measure = () => {
		const heroLetters = [...el.heroName.querySelectorAll<HTMLElement>('.letter')];
		const twins = [...el.asideName.querySelectorAll<HTMLElement>('[data-aside-letter]')];
		const count = Math.min(heroLetters.length, twins.length);
		const previous = letters;
		letters = heroLetters.slice(0, count).map((letter, i) => {
			const kept = previous.find((old) => old.el === letter);
			return {
				el: letter,
				twin: twins[i],
				// Keep the springs across a re-measure (resize, the letter spring swapping its spans in).
				spring: previous[i]?.spring ?? { x: portraitSpring.x, v: 0 },
				dx: kept?.dx ?? 0,
				dy: kept?.dy ?? 0
			};
		});
		for (const old of previous) if (!heroLetters.includes(old.el)) clearLetter(old.el);
		const heroFont = Number.parseFloat(getComputedStyle(el.heroName).fontSize);
		const asideFont = Number.parseFloat(getComputedStyle(el.asideName).fontSize);
		fontScale = heroFont > 0 && asideFont > 0 ? asideFont / heroFont : 1;
		measured = true;
	};

	const apply = (target: number, velocity: number) => {
		const a = el.heroSlot.getBoundingClientRect();
		const b = el.dockSlot.getBoundingClientRect();
		if (a.width === 0 || b.width === 0) return;

		// Portrait: interpolate between the slots; hand over to the docked copy once at rest on it.
		const q = portraitSpring.x;
		const landed = target === 1 && q === 1;
		if (q === 0) el.portrait.style.transform = '';
		else {
			const s = 1 + (b.width / a.width - 1) * q;
			el.portrait.style.transform = `translate3d(${(b.left - a.left) * q}px, ${(b.top - a.top) * q}px, 0) scale(${s})`;
		}
		el.portrait.style.visibility = landed ? 'hidden' : '';
		el.dockSlot.dataset.dock = landed ? 'docked' : 'away';
		if (blob && velocity !== 0) {
			// Box widths per second at the current size, along the flight.
			const size = a.width * (1 + (b.width / a.width - 1) * q);
			blob.dispatchEvent(
				new BlobFlowEvent(
					((b.left - a.left) * velocity) / size,
					((b.top - a.top) * velocity) / size
				)
			);
		}

		// Letters: all reads first, then the writes. A letter's home is its live centre minus the
		// translate we wrote (its scale keeps the centre); the previous frame's writes only touch
		// `translate`/`scale`, so reading the rects costs no layout.
		const spots = letters.map(({ twin }) => twin.getBoundingClientRect());
		const homes = letters.map((letter) => {
			const r = letter.el.getBoundingClientRect();
			return { x: r.left + r.width / 2 - letter.dx, y: r.top + r.height / 2 - letter.dy };
		});
		letters.forEach((letter, i) => {
			const p = letter.spring.x;
			const home = letterTarget(target, i, letters.length) === 1 && p === 1;
			letter.twin.style.opacity = home ? '' : '0';
			letter.el.style.visibility = home ? 'hidden' : '';
			if (p === 0) {
				letter.el.style.translate = '';
				letter.el.style.scale = '';
				letter.dx = letter.dy = 0;
				return;
			}
			const spot = spots[i];
			letter.dx = Math.round((spot.left + spot.width / 2 - homes[i].x) * p * 100) / 100;
			letter.dy = Math.round((spot.top + spot.height / 2 - homes[i].y) * p * 100) / 100;
			letter.el.style.translate = `${letter.dx}px ${letter.dy}px`;
			letter.el.style.scale = (1 + (fontScale - 1) * p).toFixed(4);
		});
	};

	const report = () => {
		const settled = portraitSpring.x >= 0.5;
		const flying = portraitSpring.x > 0 || letters.some((letter) => letter.spring.x > 0);
		if (settled === reported.settled && flying === reported.flying) return;
		reported = { settled, flying };
		onState(reported);
	};

	const tick = (now: number) => {
		frame = 0;
		if (!measured) measure();
		const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
		const target = dockTarget(window.scrollY, el.hero.offsetHeight);
		let moving = stepSpring(portraitSpring, target, dt);
		letters.forEach((letter, i) => {
			if (stepSpring(letter.spring, letterTarget(target, i, letters.length), dt)) moving = true;
		});
		apply(target, portraitSpring.v);
		report();
		if (moving) {
			last = now;
			frame = requestAnimationFrame(tick);
		} else last = 0;
	};

	const request = () => {
		if (!frame && alive) frame = requestAnimationFrame(tick);
	};
	const remeasure = () => {
		measured = false;
		request();
	};

	// Start at rest on the current scroll position: a reload mid-page does not replay the flight.
	measure();
	const initial = dockTarget(window.scrollY, el.hero.offsetHeight);
	portraitSpring.x = initial;
	letters.forEach((letter, i) => {
		letter.spring.x = letterTarget(initial, i, letters.length);
	});
	apply(initial, 0);
	report();

	window.addEventListener('scroll', request, { passive: true });
	window.addEventListener('resize', remeasure, { passive: true });
	const resized = new ResizeObserver(remeasure);
	resized.observe(el.hero);
	resized.observe(el.dockSlot);
	resized.observe(el.asideName);
	// The letter spring swaps its own spans in after idle (new letters to fly).
	const swapped = new MutationObserver(remeasure);
	swapped.observe(el.heroName, { childList: true, subtree: true });
	void document.fonts.ready.then(remeasure);
	el.portrait.dataset.dock = 'ready';

	return () => {
		alive = false;
		window.removeEventListener('scroll', request);
		window.removeEventListener('resize', remeasure);
		resized.disconnect();
		swapped.disconnect();
		if (frame) cancelAnimationFrame(frame);
		el.portrait.style.transform = '';
		el.portrait.style.visibility = '';
		delete el.portrait.dataset.dock;
		delete el.dockSlot.dataset.dock;
		for (const letter of letters) {
			clearLetter(letter.el);
			letter.twin.style.opacity = '';
		}
	};
}
