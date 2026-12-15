import { toast } from 'svelte-sonner';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { translateToPtBr } from './translate.ts';

vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn<() => void>() } }));

function respond(body: unknown, status = 200) {
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })))
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.mocked(toast.error).mockClear();
});

describe('translateToPtBr', () => {
	it('returns the translated text', async () => {
		respond({ text: 'Olá' });
		expect(await translateToPtBr('Hello', 'plain')).toBe('Olá');
		expect(toast.error).not.toHaveBeenCalled();
	});

	it('an empty or whitespace-only translation is a failure: null and a toast, never ""', async () => {
		for (const text of ['', '   ']) {
			respond({ text });
			expect(await translateToPtBr('Hello', 'plain')).toBeNull();
		}
		expect(toast.error).toHaveBeenCalledTimes(2);
	});
});
