# Naming

These names must agree across slices.

## Locales

- `type Locale = 'en' | 'pt-BR'`. wuchale `locales: ['en', 'pt-BR']`, source locale `en`.
- URL segment: EN has **no prefix**, pt-BR is `pt`. Mapping `segmentToLocale('pt') = 'pt-BR'`, `undefined → 'en'`.
- `<html lang>` value equals the `Locale` string (`en`, `pt-BR`). `hreflang` uses the same values plus `x-default` → EN.

## Public routes (all under `src/routes/[[lang=lang]]/`)

| Path (EN)          | Path (pt-BR)          | ISR                                                             |
| ------------------ | --------------------- | --------------------------------------------------------------- |
| `/`                | `/pt`                 | yes                                                             |
| `/projects`        | `/pt/projects`        | yes                                                             |
| `/projects/[slug]` | `/pt/projects/[slug]` | yes                                                             |
| `/resume`          | `/pt/resume`          | yes                                                             |
| `/resume.pdf`      | `/pt/resume.pdf`      | no. `+server.ts` sends a 302 to the current `/media/<hash>.pdf` |

Root-level routes, not localized:

| Path                   | Kind                                         | ISR                      |
| ---------------------- | -------------------------------------------- | ------------------------ |
| `/media/[file]`        | `+server.ts` GET, `file = <sha256hex>.<ext>` | yes, `expiration: false` |
| `/sitemap.xml`         | `+server.ts`                                 | yes                      |
| `/robots.txt`          | `+server.ts` or static                       | n/a                      |
| `/api/auth/[...all]`   | handled by `svelteKitHandler` in hooks       | no                       |
| `/api/admin/media`     | `+server.ts` POST (multipart upload)         | no                       |
| `/api/admin/translate` | `+server.ts` POST                            | no                       |
| `/admin/login`         | page plus form action (`signInSocial`)       | no                       |
| `/admin/**`            | backoffice pages, EN only                    | no                       |

## Backoffice routes

`/admin` (dashboard) · `/admin/projects` · `/admin/projects/[id]` · `/admin/experiences[/id]` · `/admin/education[/id]` · `/admin/certifications[/id]` · `/admin/skills[/id]` · `/admin/profile` · `/admin/media` · `/admin/resume` · `/admin/inbox[/id]` · `/admin/integrations`

## Database tables (snake_case in SQL, camelCase in Drizzle)

`entry` · `media_asset` · `media_blob` · `media_bytes` · `resume_file` · `contact_message` · `integration` · `revalidation_pending`. The better-auth tables (`user`, `session`, `account`, `verification`) stay as generated. Delete the demo `task` table.

## Enums

- `entry_kind`: `project | experience | education | certification | skill_group | profile`
- `project_visibility`: `public | confidential` (inside the project doc)
- `media_kind`: `image | pdf | og`
- `media_format`: `avif | webp | png | jpeg | pdf`
- `integration_kind`: `openai | resend`
- `work_mode`: `onsite | hybrid | remote` (inside the experience doc)

## Files and modules

| Module                                     | Path                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| DB client                                  | `src/lib/server/db/index.ts` (existing)                                |
| App schema                                 | `src/lib/server/db/schema.ts` (existing, replace `task`)               |
| Doc types and valibot schemas (isomorphic) | `src/lib/content/docs.ts`                                              |
| Completeness (isomorphic)                  | `src/lib/content/completeness.ts`                                      |
| View-model mappers (isomorphic)            | `src/lib/content/view-models.ts`                                       |
| Markdown renderer (isomorphic)             | `src/lib/content/markdown.ts`                                          |
| Content service (publish etc.)             | `src/lib/server/content/service.ts`                                    |
| Public read queries                        | `src/lib/server/content/public.ts`                                     |
| Revalidation                               | `src/lib/server/revalidate.ts`                                         |
| Media ingest                               | `src/lib/server/media/ingest.ts`                                       |
| Client downscale                           | `src/lib/admin/downscale.ts`                                           |
| OG generation                              | `src/lib/server/og/generate.ts`                                        |
| Secret crypto                              | `src/lib/server/crypto/secrets.ts`                                     |
| Integration access                         | `src/lib/server/integrations.ts`                                       |
| Owner guard                                | `src/lib/server/auth/guard.ts` (`requireOwner`)                        |
| Contact anti-spam                          | `src/lib/server/contact/antispam.ts`                                   |
| Remote functions                           | `src/lib/remote/admin-*.remote.ts`, `src/lib/remote/contact.remote.ts` |
| Public components                          | `src/lib/components/public/**`                                         |
| Backoffice components                      | `src/lib/components/admin/**`                                          |
| Motion primitives                          | `src/lib/motion/**`                                                    |
| Param matchers                             | `src/params.ts`                                                        |
| Universal hooks (none needed)              | `src/hooks.ts`: not created unless required                            |

## Analytics events (Vercel custom events)

`theme_toggle` · `resume_download` · `contact_submit` · `cursor_toggle`

## Cookies and storage keys

- `localStorage['theme']`: `'light' | 'dark'`. Absent means dark.
- `localStorage['cursor']`: `'off'`. Absent means on.
- `localStorage['pt_hint_dismissed']`: `'1'`.
