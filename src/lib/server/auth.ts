import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET,
	OWNER_GITHUB_ID
} from '$app/env/private';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { ownerGate } from '#lib/server/auth/owner-gate.ts';

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg', transaction: true }),
	socialProviders: { github: { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET } },
	account: { encryptOAuthTokens: true },
	onAPIError: { errorURL: '/admin/login' },
	user: {
		// Owner-only: every other identity is rejected before any user/account/session insert.
		validateUserInfo: ({ source }) => ownerGate(source, OWNER_GITHUB_ID)
	},
	plugins: [sveltekitCookies(getRequestEvent)] // keep last
});
