import { isHttpError } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vite-plus/test';
import * as remote from './admin-content.remote.ts';

// Remote wrappers are reduced to their implementation (validation happens before it in Kit, and
// the owner check must not depend on it): what is tested is that each implementation refuses an
// anonymous caller before touching anything.
const { h, spy } = vi.hoisted(() => {
	const h = { touched: [] as string[] };
	const spy = (name: string) =>
		vi.fn<() => Promise<{ ok: boolean; failed: string[] }>>(() => {
			h.touched.push(name);
			return Promise.resolve({ ok: true, failed: [] });
		});
	return { h, spy };
});

vi.mock('$app/server', () => {
	// Kit's plugin checks every export of a remote module carries `__.type`.
	const passthrough =
		(type: 'query' | 'command') => (schemaOrFn: unknown, fn?: (input: unknown) => unknown) =>
			Object.assign(fn ?? (schemaOrFn as (input: unknown) => unknown), { __: { type } });
	return {
		query: passthrough('query'),
		command: passthrough('command'),
		getRequestEvent: () => ({
			locals: {},
			request: new Request('http://localhost/_app/remote/x', { method: 'POST' })
		})
	};
});
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		h.touched.push('db');
		throw new Error('db must not be reached');
	}
}));
vi.mock('#lib/server/auth.ts', () => ({ auth: { api: { signOut: spy('signOut') } } }));
vi.mock('#lib/server/content/service.ts', () => ({
	createEntry: spy('createEntry'),
	saveDraft: spy('saveDraft'),
	publish: spy('publish'),
	unpublish: spy('unpublish'),
	discardDraft: spy('discardDraft'),
	deleteEntry: spy('deleteEntry'),
	reorder: spy('reorder'),
	setFeatured: spy('setFeatured')
}));
vi.mock('#lib/server/content/public.ts', () => ({ resolverFromIndex: spy('resolverFromIndex') }));
vi.mock('#lib/server/media/resume.ts', () => ({ resumeStaleness: spy('resumeStaleness') }));
vi.mock('#lib/server/revalidate.ts', () => ({ revalidateAll: spy('revalidateAll') }));

/** One argument shaped for every export, so a 401 can only come from the owner check. */
const arg = {
	id: '00000000-0000-4000-8000-000000000001',
	kind: 'project',
	ids: ['00000000-0000-4000-8000-000000000001'],
	featured: true,
	doc: {}
};

const exports = Object.entries(remote);

describe('admin-content remote functions', () => {
	it('owner only: the module exports remote functions', () => {
		expect(exports.length).toBeGreaterThan(0);
		for (const [, fn] of exports) expect(typeof fn).toBe('function');
	});

	it.for(exports.map(([name]) => name))(
		'owner only: %s rejects with 401 when locals.user is absent',
		async (name) => {
			h.touched.length = 0;
			const fn = (remote as Record<string, (input: unknown) => unknown>)[name];
			const outcome = await Promise.resolve()
				.then(() => fn(arg))
				.then(
					() => null,
					(e: unknown) => e
				);
			expect(isHttpError(outcome, 401)).toBe(true);
			expect(h.touched).toEqual([]);
		}
	);
});
