export interface VisibleLoop {
	/** Resume a loop whose `tick` returned `false`. */
	wake(): void;
	stop(): void;
}

/**
 * A requestAnimationFrame loop that only runs while `target` intersects the viewport and the
 * document is visible. `tick` receives the frame timestamp and the delta since the previous frame
 * (ms, capped so a resumed loop does not jump); it returns `false` to sleep until `wake()`.
 */
export function visibleLoop(
	target: Element,
	tick: (now: number, delta: number) => boolean
): VisibleLoop {
	let frame = 0;
	let last = 0;
	let inView = false;
	let asleep = false;

	const step = (now: number) => {
		const delta = last ? Math.min(now - last, 64) : 16;
		last = now;
		asleep = !tick(now, delta);
		frame = asleep ? 0 : requestAnimationFrame(step);
	};

	const sync = () => {
		const shouldRun = !asleep && inView && document.visibilityState === 'visible';
		if (shouldRun && !frame) {
			last = 0;
			frame = requestAnimationFrame(step);
		} else if (!shouldRun && frame) {
			cancelAnimationFrame(frame);
			frame = 0;
		}
	};

	const observer = new IntersectionObserver((entries) => {
		inView = entries.some((entry) => entry.isIntersecting);
		sync();
	});
	observer.observe(target);
	document.addEventListener('visibilitychange', sync);

	return {
		wake() {
			asleep = false;
			sync();
		},
		stop() {
			observer.disconnect();
			document.removeEventListener('visibilitychange', sync);
			if (frame) cancelAnimationFrame(frame);
			frame = 0;
		}
	};
}
