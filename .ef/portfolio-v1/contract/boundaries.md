# Boundaries

Transaction, cache and error boundaries. Every slice reads this file.

## Request pipeline (`src/hooks.server.ts`)

`handle = sequence(handleI18n, handleAuth, guardAdmin)`

1. **`handleI18n`** takes the locale from `event.url.pathname` (`/pt` or `/pt/...` → `pt-BR`, otherwise `en`). It wraps `resolve` in `runWithLocale(locale, …)` and replaces `%lang%` in `app.html` through `transformPageChunk`. `/admin/**` and `/api/**` always use `en`.
2. **`handleAuth`** calls `auth.api.getSession` **only** for `/admin/**`, `/api/auth/**`, `/api/admin/**` and `event.isRemoteRequest`. It always delegates to `svelteKitHandler`. Public ISR pages never touch auth or the DB through hooks, and they never emit `Set-Cookie`.
3. **`guardAdmin`**: an anonymous request to `/admin/**` (except `/admin/login`) gets a 303 redirect to `/admin/login`. A non-owner request to `/api/admin/**` gets a 401.
4. **`init: ServerInit`** awaits `loadLocales(...)` before the first request (i18n.md).

## The owner check is per function, not per path

Remote calls go to `/_app/remote/<id>`, which the path guard above does not cover. **The first statement of every admin remote function, and of every `/api/admin/**` handler, is `requireOwner()`.** A test enumerates the exports of every `src/lib/remote/admin-*.remote.ts` module, calls each one without a session, and asserts 401.

## ISR rules

- ISR routes use `export const config = { isr: { expiration: false, bypassToken: BYPASS_TOKEN, allowQuery: [] } }`, set once in `src/routes/[[lang=lang]]/+layout.server.ts`. `/media/[file]` and `/sitemap.xml` set it themselves.
- ISR loads read only `#lib/server/content/public.ts`. They never read `locals`, cookies, headers or query strings, and they never call `setHeaders` with per-user data.
- **Every deploy starts with an empty ISR cache** (Vercel, A). The first visit to each page wakes Neon. This is expected and needs no warming job.
- `/media/[file]` responds with `Cache-Control: public, max-age=31536000, immutable`. Durable edge caching comes from **ISR on the endpoint**, not from the header: Vercel's CDN ignores function responses that lack `s-maxage` (A).

## Publish (one DB transaction, then side effects)

```
tx {
  load entry FOR UPDATE
  completeness(kind, draft).ok           else → { ok:false, reason:'incomplete', missing }
  project: slug unique among published    else → 'slug_taken'
  project: experienceId published or null else → 'experience_unpublished'
  previousSlug := entry.slug
  update entry set published = draft, publishedAt = now(), slug = draft.slug (projects)
}
after commit (outside tx, failures do not roll back the publish):
  1. OG regeneration (projects, profile): satori → sharp → ingestOg → update entry.og_assets
  2. revalidate(pathsFor({ kind, slug, previousSlug })) → failed paths surfaced as a toast
```

- `unpublish` follows the same pattern: tx sets `published = null`, `publishedAt = null`, `slug = null`, then revalidates the old paths.
- `reorder` / `setFeatured` take effect immediately (they are list metadata, not content) and revalidate the lists.
- The dashboard has a **"Revalidate everything"** action (`revalidateAll`) as the manual recovery path when revalidation failed.

## `pathsFor` (both locales, apex `ORIGIN` only)

| Kind                                  | Paths (each also with the `/pt` prefix)                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| project                               | `/`, `/projects`, `/projects/<slug>`, `/projects/<previousSlug>` if it changed, `/sitemap.xml` (once) |
| experience                            | `/`, `/resume`, plus `/projects/<slug>` for every published project linked to it                      |
| education, certification, skill_group | `/`, `/resume`                                                                                        |
| profile                               | every public path (`revalidateAll`), since the header and footer appear everywhere                    |

`revalidate` sends `HEAD {ORIGIN}{path}` with `x-prerender-revalidate: BYPASS_TOKEN`, in parallel, with a timeout of 10 s each. It is a no-op when `process.env.VERCEL` is unset (local dev).

## Media upload

- Client: `downscale(file)` must produce a body ≤ 4 MB before POST `/api/admin/media`. The server **re-checks** `content-length` ≤ 4 MB and returns 413 otherwise.
- Server: `ingestImage` decodes once, fans out with `clone()`, and inserts the `media_asset` row and all `media_blob` rows in **one transaction**. A duplicate hash means `on conflict do nothing` (same bytes, same blob).
- The route sets `export const config = { maxDuration: 60 }`. Hobby allows 300 s; the real limit is 1 vCPU, because libvips runs single-threaded on glibc.

## Contact (contract/contact.md has the algorithm)

- Save the message first (one insert), then email it. An email failure leaves `notified = false` and the visitor still sees success.
- Bot rejections (honeypot, fill time too short) return the **same success response** and insert nothing.

## AI translate

- `POST /api/admin/translate` takes `{ text, kind: 'plain' | 'markdown' }` for **one field** and returns `{ text }`. `config = { maxDuration: 60 }`. The editor calls it once per field and writes only into the pt-BR **draft** field. It never saves and never publishes.
- Upstream failure → 502 with a sanitized message. Never echo the API key or the raw provider body.

## Error surfaces

- Remote `form`: field issues through `invalid(...)`. Unexpected errors go through `handleError` with a generic message.
- Admin UI: every mutation reports success or failure with `svelte-sonner`.
- Public: a missing slug or locale gives `error(404)`, rendered by the localized `+error.svelte`.
