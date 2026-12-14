import type { Action } from 'svelte/action';
import { prefersReducedMotion } from './preferences.ts';

export interface RevealOptions {
	/** Delay before the entrance, in ms (e.g. for staggering siblings). */
	delay?: number;
	/** Start offset on the y axis, in px. */
	y?: number;
}

/**
 * `use:reveal`: decorative entrance (opacity + y) when the element first scrolls into view.
 * Only elements that start below the fold are hidden, and only after hydration, so server-rendered
 * content above the fold never flashes and nothing is hidden without JS. No-op under reduced
 * motion. Never use it on content needed to understand the page.
 */
export const reveal: Action<HTMLElement, RevealOptions | undefined> = (node, options) => {
	let { delay = 0, y = 12 } = options ?? {};
	if (prefersReducedMotion() || node.getBoundingClientRect().top < window.innerHeight) return;

	node.style.opacity = '0';
	node.style.transform = `translateY(${y}px)`;

	let animation: Animation | undefined;
	const observer = new IntersectionObserver(
		(entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			observer.disconnect();
			animation = node.animate(
				[
					{ opacity: 0, transform: `translateY(${y}px)` },
					{ opacity: 1, transform: 'none' }
				],
				{ duration: 600, delay, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' }
			);
			node.style.opacity = '';
			node.style.transform = '';
		},
		{ rootMargin: '0px 0px -10% 0px' }
	);
	observer.observe(node);

	return {
		update(next) {
			({ delay = 0, y = 12 } = next ?? {});
		},
		destroy() {
			observer.disconnect();
			animation?.cancel();
		}
	};
};
