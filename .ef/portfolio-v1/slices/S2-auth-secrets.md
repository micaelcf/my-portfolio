# S2 — owner-only auth, secret crypto, scaffold cleanup · ~12 files · new

Owns: `src/lib/server/auth.ts`, `src/lib/server/auth.spec.ts`, `src/lib/server/db/auth.schema.ts`, `src/lib/server/auth/**`, `src/lib/server/crypto/**`, `src/routes/admin/login/**`, `src/routes/demo/**`, `src/lib/vitest-examples/**`, `src/routes/page.svelte.e2e.ts`, `src/cleanup.spec.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/auth.md, contract/signatures.md

Outcome: only the configured GitHub account can hold a session; email+password and the demo are gone; secrets encrypt/decrypt per contract. Deletes `src/routes/demo/**`, `src/lib/vitest-examples/**`, the scaffold `page.svelte.e2e.ts`.
Export the gate as `ownerGate(source, ownerId)` from `auth/owner-gate.ts` and wire it into `validateUserInfo` so it is unit-testable.

**C22** · RF-020 — `ownerGate` returns `undefined` for `{ method: 'oauth', oauth: { providerId: 'github', profile: { id: 4242 } } }` with owner `'4242'` (number vs string), and `{ error: 'not_allowed' }` for id `4243`, for provider `google`, and for `method: 'email'`
Proof: `vp test src/lib/server/auth.spec.ts -t "owner gate"`

**C23** · RF-020 — a rejected GitHub login (gate returns error) leaves `user`, `account` and `session` tables empty (validateUserInfo invoked through better-auth's `internalAdapter.createUser` on a test DB)
Proof: `vp test src/lib/server/auth.spec.ts -t "no rows on reject"`

**C24** · RF-020 — `POST /api/auth/sign-up/email` through `auth.handler` returns 400
Proof: `vp test src/lib/server/auth.spec.ts -t "email signup disabled"`

**C25** · RF-020 — `requireOwner()` throws a 401 `HttpError` when `locals.user` is absent and returns the user when present
Proof: `vp test src/lib/server/auth/guard.spec.ts`

**C26** · RF-020 — `/admin/login?error=not_allowed` renders "This account is not authorized"; the sign-in action redirects 303 to the URL returned by `signInSocial` (mocked)
Proof: `vp test src/routes/admin/login/page.server.spec.ts`

**C27** · RF-031 — `decryptSecret(encryptSecret(s)) === s` for ASCII and emoji input; two encryptions of the same `s` differ; tokens match `/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/`
Proof: `vp test src/lib/server/crypto/secrets.spec.ts -t "roundtrip"`

**C28** · RF-031 — flipping one character of the ciphertext or tag segment makes `decryptSecret` throw; a `v2.` prefix throws
Proof: `vp test src/lib/server/crypto/secrets.spec.ts -t "tamper"`

**C29** · RF-013 — `deriveKey('contact-token')` and `deriveKey('ip-hash')` are 32 bytes, deterministic for one secret, and differ from each other
Proof: `vp test src/lib/server/crypto/secrets.spec.ts -t "derived keys"`

**C30** · RF-040 — `src/routes/demo`, `src/lib/vitest-examples` and the `task` table are absent; no file under `src/` imports from `demo/`
Proof: `vp test src/cleanup.spec.ts`
