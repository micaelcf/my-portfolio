import { prefersReducedMotion } from '#lib/motion/preferences.ts';

// Portrait dock (RF-050, motion.md "Dock"). Loaded as its own chunk after idle.
// The portrait is rendered once, positioned over the hero slot by CSS. This controller only
// writes its `transform`, computed from the live rects of the two empty, fixed-size slots, so it
// lands exactly on the dock slot at any width and never shifts layout. Reduced motion: no
// interpolation, the portrait is either over the hero slot or on the dock slot.

export interface DockElements {
	/** Hero section: its height sets the scroll distance of the move. */
	hero: HTMLElement;
	heroSlot: HTMLElement;
	dockSlot: HTMLElement;
	portrait: HTMLElement;
}

/** Fraction of the hero height scrolled over which the portrait travels. */
const TRAVEL = 0.75;

const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** Progress of the dock, 0 (hero) to 1 (docked), for the current scroll position. */
export function dockProgress(scrollY: number, heroHeight: number, reduced: boolean): number {
	const p = Math.min(1, Math.max(0, scrollY / Math.max(1, heroHeight * TRAVEL)));
	return reduced ? (p >= 0.5 ? 1 : 0) : easeInOutCubic(p);
}

/**
 * Starts the scroll-linked controller (passive listeners, one rAF per frame at most).
 * `onProgress` receives the eased progress after every update. Returns a stop function.
 */
export function startDock(el: DockElements, onProgress: (progress: number) => void): () => void {
	let frame = 0;

	const update = () => {
		frame = 0;
		const a = el.heroSlot.getBoundingClientRect();
		const b = el.dockSlot.getBoundingClientRect();
		if (a.width === 0 || b.width === 0) return;
		const e = dockProgress(window.scrollY, el.hero.offsetHeight, prefersReducedMotion());
		const x = (b.left - a.left) * e;
		const y = (b.top - a.top) * e;
		const s = 1 + (b.width / a.width - 1) * e;
		el.portrait.style.transform = e === 0 ? '' : `translate3d(${x}px, ${y}px, 0) scale(${s})`;
		onProgress(e);
	};

	const request = () => {
		if (!frame) frame = requestAnimationFrame(update);
	};

	window.addEventListener('scroll', request, { passive: true });
	window.addEventListener('resize', request, { passive: true });
	const resized = new ResizeObserver(request);
	resized.observe(el.hero);
	resized.observe(el.dockSlot);
	update();
	el.portrait.dataset.dock = 'ready';

	return () => {
		window.removeEventListener('scroll', request);
		window.removeEventListener('resize', request);
		resized.disconnect();
		if (frame) cancelAnimationFrame(frame);
		el.portrait.style.transform = '';
		delete el.portrait.dataset.dock;
	};
}
