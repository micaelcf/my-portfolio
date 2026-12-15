import { prefersReducedMotion as reducedMotionQuery } from 'svelte/motion';
import { MediaQuery } from 'svelte/reactivity';

/** Reactive `(prefers-reduced-motion: reduce)`; read `.current` inside effects or markup. */
export { reducedMotionQuery };

/** Reactive `(pointer: fine)`; read `.current` inside effects or markup. False on the server. */
export const finePointerQuery = new MediaQuery('(pointer: fine)', false);

/** True when the user asked the OS for reduced motion. False on the server. */
export function prefersReducedMotion(): boolean {
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True when the primary pointer is precise (mouse, trackpad). False on the server and on touch. */
export function pointerFine(): boolean {
	return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
}
