import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import type { User } from 'better-auth';

/**
 * First statement of every admin remote function and `/api/admin/**` handler.
 * Only the owner can hold a session (see `ownerGate`), so a signed-in user is the owner.
 */
export function requireOwner(): User {
	const { user } = getRequestEvent().locals;
	if (!user) error(401, 'Unauthorized');
	return user;
}
