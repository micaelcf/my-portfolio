# portfolio-v1 — my-portfolio

Sources:

- `docs/features/portfolio-v1/grill-decisions-2026-12-14-portfolio-v1.md`: product decisions Q1–Q22 plus the Stage 3 amendments. **It stands in for the RFC and PRD**, because the owner chose to skip Stage 2. Authoritative.
- `.ef/portfolio-v1/contract/*`: **binding for every interface**.
- `knowledge/scaffold-baseline.md`: the verified starting state.
- `docs/features/portfolio-v1/prototypes/home.html` (P1) and `prototypes/hero.html` (P2, variant **H1**) are **layout references only**. They fix the structure and information hierarchy of the home page: hero → split, what each region shows, and the portrait docking into the left column. They do **not** specify final look, motion parameters or behaviour. Wherever a prototype differs from a grill decision or this contract, the decision wins. Never copy their code.

Feature base: no commits yet (the scaffold is untracked). Stage 4 commits the scaffold as-is first; that commit's SHA becomes the feature base.

Gates: the repo has no `ef-harness` block and no CI, so these are **proposed** from `package.json` scripts and Vite+ docs (see `contract/bindings.md`). Order at each wave boundary: `vp check` → `vp run check` → `vp test` → `node scripts/verify-build.ts html-guard` → `bunx playwright test` (from wave 3 on).
Browsers (I2): e2e runs on **Obscura** in Podman (`127.0.0.1:9223`) through `connectOverCDP`. `@chromium`-tagged tests, Vitest browser mode and Lighthouse use the installed Edge. Nothing is downloaded.
Test database: local **Podman** Postgres, container `my-portfolio-db` on `127.0.0.1:54329` (I1, `log.md`). `TEST_DATABASE_URL` points at it, and specs create and drop their own database through `createTestDb()`.

## Requirements

Public site

- `RF-001`: the home page at `/` (EN) and `/pt` (pt-BR): hero, then the split view (P1)
- `RF-002`: `/projects`, `/projects/[slug]` and `/resume` in both locales, rendering published content only
- `RF-003`: the locale switcher maps to the same page. `<html lang>`, `hreflang` alternates, canonical tags, and a dismissible pt hint when `navigator.language` starts with `pt`
- `RF-004`: dark by default, a persisted light toggle, no flash of the wrong theme
- `RF-005`: goo portrait hero: wobbling blob photo, goo satellites chasing the pointer, the greeting "Hi, I'm {name}.", headline, CTAs (P2)
- `RF-006`: the card → case-study View Transition morph
- `RF-007`: the site blob cursor (`pointer: fine` only, toggleable, off under reduced motion and on `/admin`)
- `RF-008`: micro-interactions, each with a reduced-motion path. The LCP element never starts hidden
- `RF-009`: the performance budget: first-load JS ≤ 200 KB gzip enforced in CI; Lighthouse mobile ≥ 90, LCP < 2.5 s, CLS < 0.05 run locally (`vpx scripts/lighthouse.mjs`), since the shared CI runner reports unreliable lab metrics
- `RF-010`: public pages served from ISR and revalidated on publish across both locales on the apex domain
- `RF-011`: contact links block (copy email, mailto, LinkedIn, GitHub)
- `RF-012`: contact form validated by a shared schema with per-locale messages
- `RF-013`: contact anti-spam (honeypot, server-signed fill time, 3/h per IP hash, 50/day email cap, silent bot success)
- `RF-014`: contact delivery (saved first, Resend email with Reply-To, `notified` flag)
- `RF-015`: resume PDF download through stable aliases `/resume.pdf` and `/pt/resume.pdf`
- `RF-016`: `/media/<hash>.<ext>` served immutable and ISR-cached
- `RF-017`: SEO (sitemap with hreflang, JSON-LD Person/CreativeWork, robots disallowing `/admin`, per-locale OG images)
- `RF-018`: WCAG 2.2 AA in both themes, axe-clean on every public route
- `RF-019`: Vercel Web Analytics + Speed Insights + the four custom events

Home page (from the P1/P2 prototypes)

- `RF-050`: portrait dock: the hero portrait travels (transform only) into the left column as you scroll past the hero, or into the sticky top bar on narrow viewports. No layout shift. Static under reduced motion
- `RF-051`: Now strip under the hero (current role + company, location + live local time from `timezone`, availability, résumé EN/PT)
- `RF-052`: split view: sticky left column (portrait, name, location, headline, index, résumé, GitHub, LinkedIn) and scrolling right column with sections about, experience, work, toolkit, contact
- `RF-053`: scrollspy: the index highlights the section currently in view
- `RF-054`: letter spring on the name (subtle, `pointer: fine` only, off under reduced motion, never impairs reading the name)
- `RF-055`: the whole home page is served by one data call (`getHomeData`) with no client fetches for content
- `RF-056`: monogram blob fallback when the profile has no avatar

Backoffice

- `RF-020`: GitHub OAuth only. A non-owner is rejected with no user/account/session rows. Every admin page, remote function and `/api/admin` endpoint is guarded
- `RF-021`: project editor (Q16 fields, public/confidential, optional experience link, metrics, links, cover + gallery, featured, order)
- `RF-022`: editors for experiences, education, certifications, skill groups and the profile (the profile includes a square avatar and an IANA timezone picker)
- `RF-023`: side-by-side bilingual editing with per-locale completeness badges
- `RF-024`: working copy plus published snapshot: save, publish, unpublish, discard, field-level diff
- `RF-025`: publish gate. Publishing is refused unless both locales are complete
- `RF-026`: live in-browser preview built with the real public components, with a locale toggle
- `RF-027`: Markdown editor and the sanitized, highlighted rendering pipeline with server/browser parity
- `RF-028`: media library: client downscale ≤ 4 MiB, server AVIF/WebP at 640/1280/1920, EXIF stripped, content-hashed
- `RF-029`: resume PDF upload per locale (≤ 4 MiB) and the staleness warning
- `RF-030`: inbox: list, read, archive, delete, `notified` badge
- `RF-031`: integrations (OpenAI-compatible, Resend), encrypted at rest, write-only key, test connection, https-only base URL
- `RF-032`: per-field AI translate EN → pt-BR into the draft only
- `RF-033`: dashboard: unread count, stale-resume warnings, unpublished changes, "Revalidate everything"
- `RF-034`: OG images generated on publish

Platform

- `RF-040`: scaffold residue removed (demo routes, `task` table, email+password, vitest examples)
- `RF-041`: adapter-vercel (`nodejs24.x`, ISR) and env vars declared in `src/env.ts` and `.env.example`
- `RF-042`: weekly `pg_dump` backup through a GitHub Action

## Contract

| File                                                           | Holds                                                                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [contract/bindings.md](contract/bindings.md)                   | gates, imports, env vars, validation, mutations, tests, lint, generated code                       |
| [contract/naming.md](contract/naming.md)                       | locales, routes, tables, enums, module paths, events, storage keys                                 |
| [contract/boundaries.md](contract/boundaries.md)               | hooks pipeline, owner guard, ISR rules, publish tx, `pathsFor`, upload, contact, translate, errors |
| [contract/schema.md](contract/schema.md)                       | Drizzle schema verbatim plus invariants (producer: S-schema)                                       |
| [contract/signatures.md](contract/signatures.md)               | doc types, completeness, renderer, view models, services, crypto, guard                            |
| [contract/i18n.md](contract/i18n.md)                           | `[[lang=lang]]` routing, wuchale wiring, build sequence, spike acceptance                          |
| [contract/auth.md](contract/auth.md)                           | better-auth config, login/logout, AES-GCM format, derived keys                                     |
| [contract/content-rendering.md](contract/content-rendering.md) | Markdown pipeline, sanitize schema, callouts, parity test                                          |
| [contract/media.md](contract/media.md)                         | downscale, sharp ingest, `/media` serving, resume PDF, OG                                          |
| [contract/motion.md](contract/motion.md)                       | svelte-motion rules, reduced motion, LCP, View Transitions, signature moments, theme, perf gate    |
| [contract/contact.md](contract/contact.md)                     | token, schema, handler algorithm, inbox                                                            |

## Ownership

Per-slice ownership is each slice file's `Owns:` line. Shared files and their integration owner:

| File                                                       | Integration owner                                                                                          |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `package.json`, `bun.lock`                                 | S0 (lead): every dependency is installed in wave 0; later slices request additions from the lead           |
| `src/hooks.server.ts`                                      | S0 (lead), serialised                                                                                      |
| `src/routes/[[lang=lang]]/+layout.server.ts`, `+layout.ts` | S0 (lead): later slices request changes in their report, applied at the wave boundary                      |
| `src/routes/[[lang=lang]]/+page.svelte`, `+layout.svelte`  | bootstrapped by S0 in wave 0, then owned by S8 (S0 runs alone, so no concurrent write)                     |
| `scripts/verify-build.ts`                                  | S0 (lead): implements the modes `runtime`, `isr`, `media-isr` and `js-budget` used by C1, C2, C65 and C116 |

## Slices

| Slice | Outcome                                                        | Wave | Status | File                                                                         | Checks    |
| ----- | -------------------------------------------------------------- | ---- | ------ | ---------------------------------------------------------------------------- | --------- |
| S0    | platform skeleton + compatibility spike                        | 0    | done   | [slices/S0-platform-spike.md](slices/S0-platform-spike.md)                   | C1–C11    |
| S1    | schema, doc types, completeness                                | 1    | done   | [slices/S1-schema-core.md](slices/S1-schema-core.md)                         | C12–C21   |
| S2    | owner-only auth, secrets, cleanup                              | 1    | done   | [slices/S2-auth-secrets.md](slices/S2-auth-secrets.md)                       | C22–C30   |
| S3    | Markdown pipeline                                              | 1    | done   | [slices/S3-markdown.md](slices/S3-markdown.md)                               | C31–C39   |
| S4    | tokens, fonts, UI + motion primitives                          | 1    | done   | [slices/S4-design-system.md](slices/S4-design-system.md)                     | C40–C46   |
| S5    | content service, public reads, revalidation, view models, seed | 2    | done   | [slices/S5-content-services.md](slices/S5-content-services.md)               | C47–C60   |
| S6    | media, résumé alias, OG                                        | 2    | done   | [slices/S6-media.md](slices/S6-media.md)                                     | C61–C70   |
| S7    | contact pipeline, integrations                                 | 2    | done   | [slices/S7-contact-integrations.md](slices/S7-contact-integrations.md)       | C71–C81   |
| S8    | public site                                                    | 3    | done   | [slices/S8-public-site.md](slices/S8-public-site.md)                         | C82–C96   |
| S9    | backoffice editors, preview, publish, translate                | 3    | done   | [slices/S9-backoffice-editors.md](slices/S9-backoffice-editors.md)           | C97–C107  |
| S10   | backoffice media, résumé, inbox, integrations                  | 3    | done   | [slices/S10-backoffice-media-inbox.md](slices/S10-backoffice-media-inbox.md) | C108–C112 |
| S11   | a11y, performance gate, backups                                | 4    | done   | [slices/S11-quality-gates.md](slices/S11-quality-gates.md)                   | C113–C117 |

## Out of scope

- **Deployment smoke** (needs your go-ahead and credentials): a real GitHub OAuth round trip on `micaelcf.tech`, real Resend delivery, Vercel ISR revalidation on the apex domain, and Speed Insights field data. Local proofs fake these at the boundary.

- Technical articles/blog: explicitly deferred by the owner. The Markdown pipeline and `entry` model are reusable later.
- Slug-change redirects (old project URLs 404 after a slug change). Rare for a single author.
- Media garbage collection: deletion is manual, and referenced assets are refused.
- Multi-user or roles: Q5 is owner-only.
- CAPTCHA (Q14 reopen path only).

## Landing

The feature touches every layer of an empty scaffold. It reuses the existing Drizzle client, better-auth wiring, env mechanism, vitest projects and lint config instead of adding parallel ones.

| One-way door                  | Literal shape                                                                                                                    | Alternative rejected                                                                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content storage               | one `entry` table, `kind` enum, `draft`/`published` jsonb typed by valibot                                                       | per-kind tables with per-locale columns: snapshot/diff/gate logic would be written once per kind (seven), and the public view of a draft needs a twin table per kind |
| Locale routing                | `src/routes/[[lang=lang]]/…` + `src/params.ts` matcher                                                                           | `reroute` hook: breaks typed `resolve()` (lint-required) and is reported to 404 under Vercel ISR                                                                     |
| Media bytes                   | `media_bytes.bytes` bytea (customType), content-hash PK shared by every `media_blob` variant row, ISR-cached `/media`            | Vercel Blob / R2: owner chose the DB (Q3)                                                                                                                            |
| Mutation style                | remote functions in `src/lib/remote/*.remote.ts` + `requireOwner()` first line                                                   | form actions: no Standard Schema preflight, so per-field validation would be duplicated client-side                                                                  |
| Markdown                      | in-house `renderMarkdown`, sanitize → Shiki JS engine pinned `ES2024`                                                            | Oniguruma/WASM: Shiki itself warns about mismatches across engines, which breaks Q20 parity                                                                          |
| Adapter runtime               | `adapter({ runtime: 'nodejs24.x' })`                                                                                             | `bun1.4.x` (auto-selected under bun): sharp's native addon is unverified on it                                                                                       |
| Test database                 | Podman Postgres `my-portfolio-db:54329`; `createTestDb()` makes a fresh database per spec file and applies `drizzle/` migrations | PGlite: a second driver path, and it is not the production engine. Docker: not installed. Neon branch: network-bound and shares quota (I1)                           |
| Admin e2e auth                | the seed creates an owner `user`/`session` and writes the signed cookie to `.data/e2e-session.json`; Playwright injects it       | a test-only login route: production code would carry a bypass                                                                                                        |
| Testable side-effect handlers | `handleContact(input, deps)` with injected `now`/`ip`/`db`/`fetch`; the remote `form` is a thin wrapper                          | testing through the remote endpoint: every branch would need a full request context and real time                                                                    |

## Slices

To be cut by `/ef:implement`. Mandatory ordering:

1. **S-spike** (wave 0): wuchale on Windows and Linux builds, SSR locale isolation, `[[lang]]` under Vercel ISR, svelte-motion and bits-ui on Kit 3, satori `read()` fonts, and the sharp timing on a preview deploy. If it fails, the matching reopen fires (i18n.md, R1, Q4) before any other slice starts.
2. **S-schema** (wave 1): it produces `contract/schema.md` in code plus `#lib/content/docs.ts`.
