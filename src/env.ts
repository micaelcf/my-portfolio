import { defineEnvVars } from '@sveltejs/kit/env';

/** Base64 that decodes to exactly 32 bytes (AES-256 key). */
export function parseEncryptionKey(value: string | undefined): string {
	const bytes = Buffer.from(value ?? '', 'base64');
	if (bytes.length !== 32) throw new Error('must be base64 that decodes to exactly 32 bytes');
	return value as string;
}

/** Positive GitHub user id, kept as a string for comparison with `String(profile.id)`. */
export function parseGithubId(value: string | undefined): string {
	if (!value || !/^[1-9]\d*$/.test(value)) {
		throw new Error('must be a positive numeric GitHub user id');
	}
	return value;
}

/** At least 32 characters (Better Auth secret, Vercel ISR bypass token). */
export function parseLongSecret(value: string | undefined): string {
	if (!value || value.length < 32) throw new Error('must be at least 32 characters');
	return value;
}

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'Runtime Postgres URL (Neon pooled `-pooler` URL in production).' },
	DIRECT_DATABASE_URL: {
		description: 'Direct (non-pooled) Postgres URL. Used only by drizzle-kit migrations.'
	},
	ORIGIN: {
		description: 'Public origin, e.g. `https://micaelcf.tech`. Revalidation targets this host.'
	},
	BETTER_AUTH_SECRET: {
		description: 'Better Auth signing secret; also the HKDF root for derived keys.',
		schema: parseLongSecret
	},
	GITHUB_CLIENT_ID: { description: 'GitHub OAuth app client id.' },
	GITHUB_CLIENT_SECRET: { description: 'GitHub OAuth app client secret.' },
	OWNER_GITHUB_ID: {
		description: 'Numeric GitHub user id of the only account allowed into the backoffice.',
		schema: parseGithubId
	},
	INTEGRATIONS_ENCRYPTION_KEY: {
		description: 'Base64 32-byte AES-256-GCM master key for integration secrets.',
		schema: parseEncryptionKey
	},
	BYPASS_TOKEN: {
		description: 'Vercel ISR bypass/revalidation token (≥ 32 chars). Must be set in the build env.',
		schema: parseLongSecret
	},
	GITHUB_TOKEN: {
		description:
			'GitHub token for the home page contribution and repository counts (`/api/github`). Optional: unset hides those tiles.',
		schema: (value: string | undefined) => value || undefined
	}
});
