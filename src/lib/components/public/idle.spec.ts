import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { whenIdle } from './idle.ts';

afterEach(() => {
	vi.useRealTimers();
});

// Node has no requestIdleCallback (nor does Safari), so these exercise the timer fallback.
describe('whenIdle without requestIdleCallback', () => {
	it('never runs the task later than `timeout`', () => {
		vi.useFakeTimers();
		const task = vi.fn<() => void>();
		whenIdle(task, 50);
		vi.advanceTimersByTime(49);
		expect(task).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(task).toHaveBeenCalledOnce();
	});

	it('still waits a beat for first paint when the timeout is generous', () => {
		vi.useFakeTimers();
		const task = vi.fn<() => void>();
		whenIdle(task);
		vi.advanceTimersByTime(199);
		expect(task).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(task).toHaveBeenCalledOnce();
	});

	it('cancels a pending task', () => {
		vi.useFakeTimers();
		const task = vi.fn<() => void>();
		whenIdle(task, 50)();
		vi.advanceTimersByTime(1000);
		expect(task).not.toHaveBeenCalled();
	});
});
