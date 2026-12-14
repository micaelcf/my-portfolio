import { isHttpError } from '@sveltejs/kit';
import type { User } from 'better-auth';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { requireOwner } from './guard.ts';

const { getRequestEvent } = vi.hoisted(() => ({
	getRequestEvent: vi.fn<() => { locals: { user?: User } }>()
}));
vi.mock('$app/server', () => ({ getRequestEvent }));

const owner: User = {
	id: 'u1',
	name: 'Owner',
	email: 'owner@example.com',
	emailVerified: true,
	image: null,
	createdAt: new Date(0),
	updatedAt: new Date(0)
};

beforeEach(() => getRequestEvent.mockReset());

describe('requireOwner', () => {
	it('throws a 401 HttpError when locals.user is absent', () => {
		getRequestEvent.mockReturnValue({ locals: {} });
		let thrown: unknown;
		try {
			requireOwner();
		} catch (e) {
			thrown = e;
		}
		expect(isHttpError(thrown, 401)).toBe(true);
	});

	it('returns the user when present', () => {
		getRequestEvent.mockReturnValue({ locals: { user: owner } });
		expect(requireOwner()).toBe(owner);
	});
});
