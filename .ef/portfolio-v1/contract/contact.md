# Contact (Q12 / Q13 / Q14)

## Remote module `src/lib/remote/contact.remote.ts`

```ts
export const contactToken = query(async () => issueToken());                 // non-ISR; called when the form scrolls into view
export const sendContact = form(contactSchema, async (data, issue) => { … }); // valibot schema
```

- The token comes from a remote `query`, **not** from the ISR-rendered HTML. A timestamp baked into cached HTML would be days old, which breaks Q14's server-signed fill-time check.
- Token: `t = Date.now()`, `token = t + '.' + b64url(HMAC_sha256(k_contact_token, String(t)))`.

## Schema (valibot, in `#lib/contact/schema.svelte.ts` inside a function so messages translate)

| Field     | Rule                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------- |
| `name`    | trimmed, 1–100 chars, no `\r` or `\n`                                                                   |
| `email`   | trimmed, valid email, ≤ 254 chars, no `\r` or `\n`                                                      |
| `message` | trimmed, 10–5000 chars                                                                                  |
| `locale`  | `'en'                                                                                                   | 'pt-BR'` (hidden) |
| `token`   | string (hidden)                                                                                         |
| `website` | honeypot (hidden, `autocomplete="off"`, `tabindex="-1"`, visually hidden, `aria-hidden`), must be empty |

- The client calls `sendContact.preflight(schema)` for inline errors. The server re-validates everything.
- `name` and `email` go into email headers (`Reply-To`) and the subject line, so CR/LF is rejected in the schema. Defence in depth: the Resend payload is JSON, so header injection is not reachable anyway.

## Handler algorithm

```
1. honeypot non-empty                        → return { ok: true }  (no insert)
2. verify token HMAC (timing-safe); age < 3 s or > 2 h or bad sig → return { ok: true }  (no insert)
3. ipHash = HMAC_sha256(k_ip_hash, event.getClientAddress())
4. count contact_message where ip_hash = ipHash and created_at > now() - 1h; ≥ 3 → invalid('rate_limited')  (visible: "too many messages, try later")
5. insert contact_message (notified = false) → id
6. dailyCount = count where created_at > now() - 24h
7. if dailyCount ≤ 50 and getResend() configured:
     POST https://api.resend.com/emails { from: fromAddress, to: toAddress, reply_to: email,
       subject: `Portfolio contact — ${name}`, text: message + locale + admin link }
     on 2xx → update notified = true ; on failure → log, keep notified = false
8. return { ok: true }
```

- Step 4 is the only rejection the visitor sees, because a real person can hit it. Steps 1–2 are silent.
- `getClientAddress()` on adapter-vercel derives from `x-forwarded-for` (B). If it throws, use the hash of `'unknown'`, which shares one rate bucket.
- Fire the `contact_submit` analytics event client-side on `{ ok: true }`.

## Public UI

- The links block comes first: email with a copy-to-clipboard micro-interaction plus `mailto:`, then LinkedIn and GitHub from `ProfileDoc`.
- The form sits below. Success state: "Thanks — I'll reply within a few days" (translated). It is identical for silently rejected bots.

## Backoffice inbox (`/admin/inbox`)

- The list shows newest first, unread as bold, an archived filter, and a badge for `notified = false` ("email not sent").
- The detail view marks the message read when opened, and offers archive / unarchive / delete (hard delete, with confirm) and a `mailto:` reply link.
- The dashboard shows the unread count.
