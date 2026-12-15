# Auth & secrets

Source: the AuthSecurity scout read better-auth 1.7.30 in `node_modules` directly (A).

## `src/lib/server/auth.ts` (target shape)

```ts
import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET,
	OWNER_GITHUB_ID
} from '$app/env/private';
import { betterAuth } from 'better-auth/minimal'; // keep minimal: drizzle adapter, no Kysely
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg', transaction: true }),
	socialProviders: { github: { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET } },
	account: { encryptOAuthTokens: true },
	onAPIError: { errorURL: '/admin/login' },
	user: {
		validateUserInfo: ({ source }) => {
			if (
				source.method !== 'oauth' ||
				source.oauth?.providerId !== 'github' ||
				String(source.oauth.profile?.id) !== OWNER_GITHUB_ID
			) {
				return { error: 'not_allowed' };
			}
		}
	},
	plugins: [sveltekitCookies(getRequestEvent)] // keep last
});
```

- **No `emailAndPassword` key.** With it absent, `/sign-up/email` throws BAD_REQUEST (`api/routes/sign-up.mjs:145`).
- **No `disableSignUp`.** It would block the owner's first login. `validateUserInfo` already rejects everyone else before any `user`/`account`/`session` insert (`db/internal-adapter.mjs:188-216`, `oauth2/link-account.mjs:229-240,316-331`). The transient `verification` (state) row is deleted in the callback either way.
- Read the GitHub id **only** from `source.oauth.profile.id`, and compare it with `String(...)`. It is typed `string` but is a number at runtime. `data.user.id` is the local id, never the GitHub one.
- The callback URL registered on the GitHub OAuth app is `{ORIGIN}/api/auth/callback/github`. Dev and prod need separate OAuth apps.
- The schema is unchanged by removing email+password (`account.password` is always generated). Run `vp run auth:schema` anyway, then diff the result.

## Login and logout

- `/admin/login/+page.server.ts`: a form action calls `auth.api.signInSocial({ body: { provider: 'github', callbackURL: '/admin', errorCallbackURL: '/admin/login' } })` and then does `redirect(303, url)`. `sveltekitCookies` forwards the state cookie. This is the one place the plugin matters.
- The page shows `?error=not_allowed` as "This account is not authorized".
- Logout: a remote `command` calls `auth.api.signOut({ headers: getRequestEvent().request.headers })`, then the client navigates to `/admin/login`.

## Owner guard

- `requireOwner()` reads `getRequestEvent().locals.user` and throws `error(401)` when it is absent. Only the owner can hold a session, so a session alone proves ownership.
- CSRF protection is built in. SvelteKit 3 blocks cross-origin form POSTs in prod and allows same-origin only for remote functions (`kit/src/runtime/server/csrf.js:49-56,76-78`). better-auth also checks `Origin` on non-GET requests to `/api/auth`. No extra config is needed.

## Integration secret encryption (AES-256-GCM, `node:crypto`)

```
key   = base64decode(INTEGRATIONS_ENCRYPTION_KEY)  // exactly 32 bytes, validated in src/env.ts
iv    = randomBytes(12)                             // fresh on every encrypt
c     = createCipheriv('aes-256-gcm', key, iv); ct = concat(c.update(plain,'utf8'), c.final()); tag = c.getAuthTag() // 16 bytes
token = 'v1.' + b64url(iv) + '.' + b64url(tag) + '.' + b64url(ct)
decrypt: split, check prefix 'v1', createDecipheriv(..., iv).setAuthTag(tag), update+final. Any failure → throw.
```

- `secret_last4` = the last 4 characters of the plaintext when the key has 16 characters or more, else `''` (on a shorter key the last 4 would be a quarter or more of the secret). It is stored separately, and that is the **only** part of the key that ever reaches a load function or the client. A listed integration row always has a stored key, so `/admin/integrations` shows "Stored key" from the row's presence (`••••` or `••••<last4>`), never from `secret_last4` being non-empty.
- `saveIntegration(kind, config, null)` keeps the existing ciphertext, so the "replace key" action is optional on edit.
- `openai.baseUrl` must be an `https:` URL, or `http://localhost` / `http://127.0.0.1` when `dev`. Strip any trailing `/`.
- Test connection: `GET {baseUrl}/models` with `Authorization: Bearer <key>`, a 10 s timeout, and the result reduced to `{ ok, status }`.
- Resend test: `GET https://api.resend.com/domains` with the key, reduced to `{ ok, status }`.

## Derived keys (no new env vars)

`hkdf('sha256', BETTER_AUTH_SECRET, salt='portfolio-v1', info=<label>, 32)` with these labels:

- `contact-token`: the HMAC key for the contact fill-time token
- `ip-hash`: the HMAC key for `contact_message.ip_hash`. Raw IPs are never stored.
