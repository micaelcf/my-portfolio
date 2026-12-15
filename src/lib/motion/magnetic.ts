import type { Action } from 'svelte/action';
import { pointerFine, prefersReducedMotion } from './preferences.ts';

export interface MagneticOptions {
	/** Fraction of the pointer offset from the centre the element follows (0–1). */
	strength?: number;
	/** Maximum travel, in px. */
	max?: number;
}

/**
 * `use:magnetic`: the element leans toward the pointer while hovered and eases back on leave.
 * Writes only the independent `translate` property (never `transition` or `transform`), so it
 * composes with the element's own styles. rAF runs only while the element is moving.
 * Only with `(pointer: fine)` and no reduced-motion preference.
 */
export const magnetic: Action<HTMLElement, MagneticOptions | undefined> = (node, options) => {
	let { strength = 0.3, max = 10 } = options ?? {};
	if (!pointerFine() || prefersReducedMotion()) return;

	const target = { x: 0, y: 0 };
	const current = { x: 0, y: 0 };
	let frame = 0;

	const step = () => {
		current.x += (target.x - current.x) * 0.2;
		current.y += (target.y - current.y) * 0.2;
		const settled = Math.abs(target.x - current.x) < 0.05 && Math.abs(target.y - current.y) < 0.05;
		if (settled) {
			current.x = target.x;
			current.y = target.y;
		}
		node.style.translate =
			current.x || current.y ? `${current.x.toFixed(2)}px ${current.y.toFixed(2)}px` : '';
		frame = settled ? 0 : requestAnimationFrame(step);
	};

	const start = () => {
		if (!frame) frame = requestAnimationFrame(step);
	};

	const onMove = (event: PointerEvent) => {
		const rect = node.getBoundingClientRect();
		const dx = (event.clientX - (rect.left + rect.width / 2)) * strength;
		const dy = (event.clientY - (rect.top + rect.height / 2)) * strength;
		target.x = Math.max(-max, Math.min(max, dx));
		target.y = Math.max(-max, Math.min(max, dy));
		start();
	};

	const onLeave = () => {
		target.x = 0;
		target.y = 0;
		start();
	};

	node.addEventListener('pointermove', onMove, { passive: true });
	node.addEventListener('pointerleave', onLeave);

	return {
		update(next) {
			({ strength = 0.3, max = 10 } = next ?? {});
		},
		destroy() {
			if (frame) cancelAnimationFrame(frame);
			node.removeEventListener('pointermove', onMove);
			node.removeEventListener('pointerleave', onLeave);
			node.style.translate = '';
		}
	};
};
