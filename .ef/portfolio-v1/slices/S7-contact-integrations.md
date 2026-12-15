# S7 — contact pipeline and integration storage · ~10 files · new

Owns: `src/lib/server/integrations.ts`, `src/lib/server/integrations.spec.ts`, `src/lib/server/contact/**`, `src/lib/contact/**`, `src/lib/remote/contact.remote.ts`, `src/lib/components/public/ContactForm.svelte`, `src/lib/components/public/ContactForm.svelte.spec.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/schema.md, contract/signatures.md, contract/auth.md, contract/contact.md, contract/i18n.md

Outcome: a visitor's message is validated, filtered, rate-limited, stored and (when allowed) emailed; integration secrets are stored encrypted and only ever exposed as last-4. Handler logic lives in `contact/handler.ts` as `handleContact(input, deps)` with injected `now`, `ip`, `db`, `fetch` so every branch is unit-provable; the remote `form` is a thin wrapper.

**C71** · RF-012 — the schema rejects: empty name, name with `\n`, email `a@b`, email with `\r`, message of 9 chars, message of 5001 chars; error messages differ between `en` and `pt-BR`
Proof: `vp test src/lib/contact/schema.spec.ts`

**C72** · RF-013 — a non-empty honeypot returns `{ ok: true }` and inserts no row
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "honeypot"`

**C73** · RF-013 — a token aged 2 s, aged 3 h, or with a modified signature returns `{ ok: true }` and inserts no row; a token aged 5 s passes
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "fill time"`

**C74** · RF-013 — the 4th accepted submission from the same IP within 60 min returns the `rate_limited` issue; from a different IP it succeeds
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "rate limit"`

**C75** · RF-013 — the stored `ip_hash` is 64 hex chars and does not contain the raw IP
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "ip hash"`

**C76** · RF-014 — the message row exists before the Resend call; a Resend 500 leaves `notified = false` and the result is `{ ok: true }`; a Resend 200 sets `notified = true`
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "delivery"`

**C77** · RF-014 — the Resend request body has `reply_to` = sender email, `to` = configured `toAddress`, `from` = configured `fromAddress`, and `Authorization: Bearer <decrypted key>`
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "payload"`

**C78** · RF-013 — with 50 messages already in the last 24 h, a valid submission is stored and no Resend request is made
Proof: `vp test src/lib/server/contact/handler.spec.ts -t "daily cap"`

**C79** · RF-031 — `saveIntegration('openai', cfg, null)` keeps the previous ciphertext; `listIntegrations()` items contain `secretLast4` and no `apiKey`/`secretCiphertext` keys
Proof: `vp test src/lib/server/integrations.spec.ts -t "write-only"`

**C80** · RF-031 — `saveIntegration('openai', { baseUrl: 'http://evil.dev', model }, key)` throws; `https://api.openai.com/v1/` is stored as `https://api.openai.com/v1`
Proof: `vp test src/lib/server/integrations.spec.ts -t "base url"`

**C81** · RF-012 — submitting `ContactForm` empty shows three field errors without a network request (preflight); a valid submit shows the success message
Proof: `vp test src/lib/components/public/ContactForm.svelte.spec.ts`
