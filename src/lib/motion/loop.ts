/**
 * A requestAnimationFrame loop that only runs while `target` intersects the viewport and the
 * document is visible. `tick` receives the frame timestamp and the delta since the previous frame
 * (ms, capped so a resumed loop does not jump). Returns a stop function.
 */
export function visibleLoop(
	target: Element,
	tick: (now: number, delta: number) => void
): () => void {
	let frame = 0;
	let last = 0;
	let inView = false;

	const step = (now: number) => {
		const delta = last ? Math.min(now - last, 64) : 16;
		last = now;
		tick(now, delta);
		frame = requestAnimationFrame(step);
	};

	const sync = () => {
		const shouldRun = inView && document.visibilityState === 'visible';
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

	return () => {
		observer.disconnect();
		document.removeEventListener('visibilitychange', sync);
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
	};
}
