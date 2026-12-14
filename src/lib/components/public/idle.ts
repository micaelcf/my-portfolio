/**
 * Runs `task` once the main thread is idle (or after `timeout` ms at the latest), so heavy
 * effects load as separate chunks after first paint. Returns a cancel function.
 */
export function whenIdle(task: () => void, timeout = 2000): () => void {
	if (typeof requestIdleCallback === 'function') {
		const handle = requestIdleCallback(task, { timeout });
		return () => cancelIdleCallback(handle);
	}
	const timer = setTimeout(task, 200);
	return () => clearTimeout(timer);
}
