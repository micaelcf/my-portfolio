# portfolio-v1 — log

Append-only.

## Stage 3: perspective discovery (2026-12-14)

The owner skipped Stage 2 (RFC/PRD), so the grill-decisions document is the doc set, and amendments are made there.

### Step 1: anchor check

| Claim (grill-decisions)                                | Verdict  | Evidence                                               |
| ------------------------------------------------------ | -------- | ------------------------------------------------------ |
| `src/lib/server/auth.ts:12` enables `emailAndPassword` | VERIFIED | line 12: `emailAndPassword: { enabled: true },`        |
| Demo `signUpEmail` action is public                    | VERIFIED | `src/routes/demo/better-auth/login/+page.server.ts:40` |
| `adapter-bun` in `vite.config.ts`                      | VERIFIED | `:5` import, `:281` `adapter: adapter()`               |
| demo `task` table at `schema.ts:3`                     | VERIFIED | `src/lib/server/db/schema.ts:3`                        |
| `src/app.html` has no theme handling                   | VERIFIED | no `data-theme`/class or inline script                 |
| no mail dependency or env var                          | VERIFIED | grep `package.json`, `src/env.ts`                      |
| package manager is bun 1.4.5                           | VERIFIED | `package.json:56-58`, `bun.lock`                       |
| vitest `client`/`server` projects                      | VERIFIED | `vite.config.ts:291,305`                               |
| `#lib` import alias                                    | VERIFIED | `package.json:7-8`                                     |
| `ORIGIN` empty in `.env.example`                       | VERIFIED | `.env.example:4`                                       |
| `enhanced-img` plugin registered                       | VERIFIED | `vite.config.ts:1,272`                                 |

Counts: VERIFIED 11 · MOVED 0 · CHANGED 0 · FICTION 0 · N/A 0.
New fact: Kit 3 config lives in `vite.config.ts` `sveltekit({...})`, and there is no `svelte.config.js`.

### Step 2: scout fan-out

Run because the libraries' behaviour on this exact stack could not be named in advance. Six disjoint axes, each with its own lens:

- KitConventions (evidence-audit)
- HostingData (pre-mortem)
- AuthSecurity (red-team)
- I18nWuchale (assumption-surfacing)
- UiMotionLibs (second-order)
- ContentMedia (pre-mortem)

Full reports are at `agent://<name>`.

### Step 3: triage

Contradictions, ranked by consequence:

1. **wuchale #485/#514**: production builds run in dev mode and write catalogs, and that fails with EPERM on Windows. Matches Q6's "Would reopen if". → bucket 3 → R1.
2. **ISR × locale routing**: `reroute` breaks typed `resolve()`, loses the locale on split deploys, and is reported to 404 under Vercel ISR (C). → bucket 2: `[[lang=lang]]` plus a `defineParams` matcher. Verified `src/params.ts` exporting `params` (`kit/src/core/sync/write_client_manifest.js:190`).
3. **Remote functions bypass ISR** (adapter-vercel 7.0.5). → bucket 2: public data comes only from `load`.
4. **`/media` header alone is not edge-cached** (needs `s-maxage`, and the CDN cache is ephemeral). → bucket 2: ISR on the endpoint.
5. **Contact fill-time token baked into ISR HTML would be stale** (my own Q14 wording plus ISR). → bucket 2: token issued by a remote `query`.
6. **Remote calls bypass the `/admin` path guard** (`/_app/remote/*`). → bucket 2: `requireOwner()` as the first statement, plus an enumeration test.
7. **better-auth `getSession` on public ISR pages** could emit Set-Cookie into cache. → bucket 2: auth only on admin, api and remote requests (`event.isRemoteRequest`, `kit/types/index.d.ts:710`).
8. **better-auth `disableSignUp` blocks the owner's first login.** → bucket 2: `validateUserInfo` allowlist only.
9. **remark-directive mangles prose** (`10:30`). → bucket 2: in-house GFM-alert-style `remarkCallout`.
10. **Footnotes double-prefixed under sanitize** (remark-gfm#28). → bucket 2: `clobberPrefix: ''`.
11. **Sanitize after Shiki would need `style`**. → bucket 2: sanitize → Shiki.
12. **Shiki `target: 'auto'` differs between runtimes**. → bucket 2: pin `ES2024`, JS engine only.
13. **`LazyMotion` gives no size saving** in svelte-motion. → bucket 2: named `Motion*` imports.
14. **`reducedMotion="user"` still animates opacity and colour**. → bucket 2: hero and cursor branch on `useReducedMotionConfig`.
15. **`layoutId` across routes undocumented**. → bucket 2: native View Transitions via `onNavigate`.
16. **Bits UI has no Toast**. → bucket 2: `svelte-sonner`. Plus the required peer `@internationalized/date`.
17. **Safari turns WebP into PNG in `convertToBlob`**. → bucket 2: JPEG intermediate.
18. **drizzle pg-core has no `bytea`**. → bucket 2: `customType`.
19. **adapter-vercel under bun auto-selects the Bun runtime**. → bucket 2: pin `nodejs24.x`.
20. **sharp is only transitive**. → bucket 2: direct dependency.
21. **Hobby limits are 300 s / 1 vCPU, not ~10 s** (correction to Q4/Q7 premises). → no decision change. Keep `maxDuration: 60`.
22. **postgres.js hex-encodes bytea (~2× egress)**. → bucket 2: only `/media` reads bytes, ISR-cached.
23. **resvg stale and redundant**. → bucket 2: satori → sharp.

Bucket 2 is empty after the answers above, and bucket 3 holds only R1.

### Step 4: grill (repo altitude)

#### R1 — wuchale's open build bugs partly trigger Q6's reopen condition. Keep it or switch?

**Decision.** Keep wuchale, gated. Extraction runs as an explicit step (`wuchale && vp build`), with `ai: null` and committed catalogs. The first Stage 4 slice (S-spike) proves the Windows build, SSR locale isolation and `[[lang]]` under ISR. If that fails, switch to Paraglide before any UI copy exists.

**Why.**

1. The owner wants the zero-wrapper authoring that wuchale gives.
2. Its SSR model (AsyncLocalStorage `runWithLocale`) is the correct per-request isolation (A, source).
3. The maintainers' own workaround and planned fix both converge on "extract before build", which this adopts now.

**Evidence.** A: issues #485 and #514 read on GitHub, plus wuchale source on `main`. C: compatibility with Kit 3 and Vite+ (untested).
**Dissent.** Paraglide is mature and has an official SvelteKit integration, so it carries no spike risk.
**Riskiest assumption.** Running `wuchale` before `vp build` avoids the EPERM failure on Windows.
**Test.** S-spike acceptance 1–3 (`contract/i18n.md`).
**Would reopen if.** S-spike fails acceptance 1–3, or the #485 fix changes the CLI contract again.
**Supersedes.** Q6's implicit "plugin-driven extraction".

### Decisions taken in discovery (vetoable)

Every bucket-2 item above is recorded in the contract files with its evidence. The ones a human might want to veto:

- **The one-table `entry` content model** (`draft`/`published` jsonb). See the Landing table in `checks.md`.
- **Remote functions for all mutations**, with `@sveltejs/kit` pinned exactly because they are experimental.
- **Backoffice is EN-only** and excluded from wuchale extraction.
- **valibot** as the validation library.
- **`featured` / `position` take effect immediately** instead of going through publish.
- **The callout syntax changed** from `:::callout` to `> [!NOTE]` (prose safety).

## Stage 4 — extract (2026-12-14)

### I1 — What do DB-backed tests and e2e run against locally?

**Decision.** Podman Postgres (owner's call: "use everything on podman"). Container `my-portfolio-db` on `127.0.0.1:54329`, managed via `compose.yaml`. Specs get a fresh database per file through `createTestDb()`, and e2e uses a seeded `e2e` database.
**Why.** Docker is absent. Podman 6.2 (WSL machine) is running and already hosts other stacks (`edgedns-local-*`, Postgres on 24432), which stay untouched. A real Postgres engine is the same engine as production.
**Evidence.** A: `podman ps` output; `docker: command not found`.
**Dissent.** PGlite needs no daemon.
**Would reopen if.** The Podman machine is unavailable when proofs run.

### I2 — Which browser do Playwright tests use?

**Decision.** Owner's call: Playwright over **Obscura**, so the PC doesn't get bloated. Obscura runs as a Podman container, and e2e connects through `connectOverCDP`. Chromium-only test subjects (View Transitions, clipboard, axe), Vitest browser mode and Lighthouse use the **already-installed Edge** through `channel: 'msedge'`. Nothing is downloaded. `playwright install` is removed from `test:e2e`.
**Evidence.** A: the Obscura README (CDP server, Docker image ~57 MB, `--allow-private-network` needed for localhost, "some Web APIs, … compositor effects … may differ from Chromium"). Vitest's playwright provider launches browsers; it has no CDP-attach option (B).
**Dissent.** Running everything on Edge means one engine, and the results equal what users see in Chromium.
**Would reopen if.** Obscura fails more than a handful of non-`@chromium` e2e checks for engine reasons (then move those to the `edge` project and note it per check).

**Also settled.** Local proofs fake the external boundaries now. A deployment smoke check (OAuth, Resend, live ISR, Speed Insights) runs later, only with the owner's go-ahead.

## Wave 0 landed (2026-12-14) — S0 green, R1 spike passed

Commits: `385d249` (feature base, scaffold), `5300630` (docs), `fbbf75f` (S0), `757f2fa` (docs).
Checks closed: C1–C11, all proofs run after the last edit.

- C1/C2: `verify-build.ts runtime|isr`: 10 functions on nodejs24.x, and the `[[lang=lang]]` page plus `__data.json` are ISR.
- C3/C4/C6: Playwright on Obscura, 4/4 passing.
- C5: two consecutive `bun run build` runs on Windows exit 0 and leave `src/locales` clean. **R1 holds; wuchale stays.**
- C7–C11: `vp test`, 17/17 passing.

Discovered while building (none changes a decision):

- **wuchale rewrites strings in components under test.** The Vitest client project loads the English catalog through `src/e2e/vitest-setup-client.ts`. Without it, strings render as `[i18n-404:n]`.
- **Obscura on Podman/WSL**:
  - It refuses a non-loopback bind without `OBSCURA_CDP_TOKEN` (≥ 32 bytes, sent as `Authorization: Bearer`).
  - It returns 403 when the container port differs from the published port, so both are 9223.
  - `host.containers.internal` resolves to the rootless gateway, which does not reach Windows. Browser contexts use the Windows host's WSL vSwitch IPv4, read at runtime in `src/e2e/fixtures.ts` (`OBSCURA_APP_URL` overrides it).
  - The host-side `request` fixture keeps `localhost`.
- **Generated wuchale files** (`src/locales/*.js`) are excluded from fmt and lint. `src/locales/.wuchale/` is gitignored.
- **`verify-build` is TypeScript** (`node scripts/verify-build.ts`, Node 25 strips types natively). `scripts/` was added to `tsconfig.json`.
- **The local `.vercel/output` embeds absolute Windows handler paths**, so it is not deployable from this machine. Vercel rebuilds on Linux, so this is fine.
- **`CI=1` is set in this shell**, so Playwright's `reuseExistingServer` is false and every e2e run rebuilds (~90 s).
- **Known leftovers owned by S2**: `src/routes/demo/**` (fails `svelte-check`) and `src/lib/vitest-examples/Welcome.svelte.spec.ts` (fails lint).

## Wave 1 landed (2026-12-14) — S1–S4 green

Commits: `bf06bda` (boundary config), `150494f` (S1), `206e5f6` (S2), `d2e2447` (S3), `4abffe0` (S4), `e281699` (catalogs).
Checks closed: C12–C46. Gates at the boundary, all after the last edit:

- `vp check`: 0 errors (10 warnings: spec style).
- `vp run check` (svelte-check): 0 errors.
- `vp test --run`: 124/124.
- `verify-build.ts html-guard`: passing.
- C12 re-check: `drizzle-kit generate` reports no changes and the tree is clean.

Builder decisions worth knowing (in their reports; none moves a contract):

- **S1** `createTestDb()` returns `TestDb = { db; close() }` and drops its database with `force`. Draft schemas check shape only. Completeness paths use dots (`metrics.0.label`, `cover.alt`).
- **S2**
  - Kit 3 `redirect()` needs `{ external: ['https://github.com'] }` for the OAuth redirect.
  - `decryptSecret` rejects any segment that does not re-encode to exactly the same text, which defeats base64 single-character malleability.
  - `@better-auth/core@1.7.30` is a devDependency, used for `runWithEndpointContext` in specs.
- **S3**
  - Any absolute http(s) link is external; the renderer stays isomorphic and never reads `ORIGIN`.
  - The `<picture>`/lazy enhancement of Markdown images moves to `toProjectPageVM` (S5); it needs the media index.
- **S4**
  - Geist variable WOFF2 (latin + latin-ext) is self-hosted in `static/fonts`. `--faint` changed to `#7c7c7c` (dark) and `#6b6b6b` (light) to clear 4.5:1.
  - `InkCursor` takes a `pathname` prop. `setCursorEnabled()` lives in `#lib/motion/cursor.ts`.
  - Under reduced motion `GooPortrait` shows no satellites at all, instead of frozen ones.

Discovered at the boundary:

- **oxlint does not enforce `svelte/no-at-html-tags` on templates.** I added the `verify-build.ts html-guard` source gate, which allows `{@html}` only in `Prose.svelte`, and added it to the boundary gates.
- **wuchale extracted the SVG keyword `SourceGraphic`.** The redundant `in` attribute (the default for the first primitive) was removed from both goo filters.
- **wuchale left a stray `src/locales/main.loader.svelte.js.<hex>`** temp file (non-atomic rename, the #514 family) after concurrent dev/test runs. Deleted. Watch for it at boundaries.
- **First browser-spec runs reloaded mid-test while Vite optimized deps.** Fixed with `optimizeDeps.include` for `@vercel/analytics`, `bits-ui` and `@humanspeak/svelte-motion`.

## Wave 2 landed (2026-12-14) — S5–S7 green

Commits: `321cae9` (boundary config), `5506ae9` (S5), `ceb147d` (S6), `e678141` (S7).
Checks closed: C47–C81. Gates at the boundary, all after the last edit:

- `vp check`: 0 errors. I fixed 18 boundary errors myself: `require-await` and unsafe-`any` in specs, plus the wuchale config typing.
- `vp run check`: 0 errors.
- `vp test --run`: 225/225.
- `html-guard`: passing.
- `bun run build` succeeds.
- `verify-build.ts`: `media-isr` passes (closes C65); `runtime` reports 14 functions on nodejs24.x; `isr` passes.

Contract deviations accepted (they are additive or forced, and none weakens a requirement):

- **S5**
  - `PublishResult` on success is `{ ok: true; failed: string[] }`, and `unpublish`, `reorder` and `setFeatured` return `{ failed }`. The S9 toast uses it.
  - `Change.projectSlugs` keeps `pathsFor` synchronous. `revalidateAll` = profile plus all project slugs.
  - New optional inputs: `toProjectCardVM(…, experience?)`, `HomeInput.experienceById?` and `toProjectPageVM(…, bodyImages?)`, the last built by `bodyImagesFromIndex`.
  - View models emit no words: "Present" and the work-mode labels are UI strings for S8.
  - `getHomeData`/`getResumeData` throw when no profile is published.
  - Not enforced, because the contract has no failure reason for them: media references existing at publish, and unpublishing an experience that published projects link to (those reads return `experience: null`). **Stage 5 should weigh both.**
- **S6**
  - Re-ingesting identical bytes returns the existing `assetId`.
  - The upload route answers 400, 413, 415 and 401.
  - The client downscale target is `MAX_FILE_BYTES` (4 MiB − 64 KiB), so the multipart body stays under the route's cap; S10 uses it for PDFs too.
  - `downscale` returns files already within limits untouched (keeps PNG alpha).
- **S7**
  - `sendContact` is `form('unchecked', …)`, validating with `contactSchema()` inside `runWithLocale(hidden locale)`. The contract's `form(contactSchema, …)` would freeze the server's messages to the module-load locale.
  - The honeypot and token accept any string, so bots reach the silent `{ ok: true }`.
  - `ContactForm` takes an injectable `getToken` prop. The browser spec fakes only `fetch` against the real Kit client form.

Discovered at the boundary:

- **@wuchale/svelte gives `.svelte.ts` files no runtime inside functions.** Its default `runtime.initReactive` special-cases only `.svelte.js`, so strings in functions fail with `ReferenceError: _w_runtime_ is not defined`. Fixed in `wuchale.config.js` by mapping `.svelte.ts` → `.svelte.js` for both reactive deciders. Vitest kept serving stale transforms until its cache was cleared.
- **The shell carries `DATABASE_URL=…localhost:5432/local`** (the EdgeDNS stack), which wins over `.env`. `playwright.config.ts` now builds the e2e server env from `.env` plus explicit overrides (`portfolio_e2e`, `ORIGIN=http://localhost:4173`) and seeds through `globalSetup`. Gates run with `DATABASE_URL`, `ORIGIN` and `BETTER_AUTH_SECRET` unset.
- **The seed runs outside Vite**, with `node:module.registerHooks` serving `$app/env/private` and no-op OG. Seeded entries have no OG images until they are republished.
- **nft lists sharp's optional platform binaries as unresolved** on Windows (only `sharp-win32-x64` is installed). The Vercel Linux build must resolve `@img/sharp-linux-x64`; this goes on the deploy smoke checklist.
- S7 filled pt-BR for its own msgids under a one-off lead exception, and the lead reviewed them. All catalog strings are translated.

## Lead notes during wave 3

- **DB safety.** The shell exports another project's `DATABASE_URL` (`localhost:5432/local`), and a local host passes the seed's host check.
  - `scripts/seed.ts` now resets only databases named `portfolio` or `portfolio_<suffix>`. I proved the refusal with `DATABASE_URL=…5432/local`: it throws before connecting.
  - `drizzle.config.ts` prefers this repo's `.env` over the shell; with the foreign URL exported it still resolved to `portfolio`.
- **Obscura limits** (from S10): it has no `DataTransfer`, so `setInputFiles` throws, and it serializes `button.disabled = false` as the attribute `disabled="false"`. File-upload tests and tests with pending-guarded buttons run on Edge, tagged `@chromium`.
- **Deploy smoke checklist additions** (cannot be proven locally):
  - Vercel's Linux build must bundle `@img/sharp-linux-x64`. Never deploy a Windows `--prebuilt` output: it bundles only `sharp-win32-x64`.
  - Submit the contact form from two networks and check for two distinct `ip_hash` values. If `getClientAddress()` fails, every visitor falls into one `'unknown'` bucket, and the 3/h limit would lock the form for everyone.
  - An unknown single segment such as `/xyz` must return a cheap 404, rejected by the `lang` matcher before any DB read, and must not be stored as a permanent ISR entry.

## Wave 3 landed (2026-12-14) — S8–S10 green

Commits: `0a63d00` (e2e harness), `0223c2e` (DB guard), `cd5d7cd` (boundary e2e config), `6e04715` (S8), `bb933da` (S9), `6f791aa` (S10).
Checks closed: C82–C112. Gates at the boundary, all after the last edit:

- `vp check`: 0 errors.
- `vp run check`: 0 errors, after fixing one import: `RemoteFormField` comes from `$app/server`, not `@sveltejs/kit`.
- `vp test --run`: 38 files, 256 passed, 3 skipped (pre-existing `-t` partitions).
- `html-guard`: passing.
- `bunx playwright test` via `scripts/e2e.ts` on the build: **35/35**.
- `verify-build.ts`: `runtime` reports 59 functions on nodejs24.x; `isr` and `media-isr` pass.

Boundary fixes:

- `uploadMedia` moved to `src/lib/admin/upload.ts` (it was requested by both S9 and S10).
- `workers: 1`, because there is one seeded database.
- The `i18n.e2e.ts` marker is now the hero CTA.
- The `admin.e2e.ts` profile test opens the picker from "Choose" or "Change", because S8's home tests attach an avatar to the shared profile. C103 is unchanged.
- The seed guard moved to the database actually reset (`seed.spec` uses the server's `postgres` db only to create `portfolio_e2e`).

**Proof deviations, for Stage 5:**

- **S9 and S10 tagged every admin e2e `@chromium`**, so those tests run on the installed Edge. The proof commands as written still select them, through the `edge` project.
  - Reasons: Obscura has no `DataTransfer`; it writes `disabled="false"` as an attribute; and **the backoffice never finishes hydrating on Obscura**, though it does on Edge.
  - The public site hydrates on Obscura. Stage 5 should confirm the admin hydration failure is an engine gap (e.g. a missing API used by bits-ui or svelte-sonner) and not a product defect.
- **S8 read C82 with the seeded name** (`Hi, I'm ${profile.name}.`), per `contract/motion.md:54` "Hi, I'm {name}." (lead-approved).
- **C93 dispatches a click event on the fixed pt-hint button**, because Obscura positions `position: fixed` against the document.

Open items for Stage 5:

- **`/resume` renders no PDF download buttons.** `getResumeData` does not report which locales have a PDF; the home Now strip and left column do link `/resume.pdf` and `/pt/resume.pdf`. Weigh this against the résumé requirement.
- **S8's e2e attaches avatar, résumés and OG cards to the shared DB at run time.** Seeding them would remove the coupling between files.
- **JSON-LD is rendered through `<svelte:element this="script">` with `<`, `>` and `&` escaped**, not `{@html}`. Verify no profile text can break out of the script element.
- **Shared e2e fixture state:** S9's test restores the `entry` rows after each test; S8 re-arranges idempotently.
- **Dev only:** the first preview load gets "Outdated Optimize Dep" 504s from Shiki and unified. This is not a build issue.

## Wave 4 landed (2026-12-14) — S11 green; all 117 checks green

Commits: `aa27dfa` (axe-core, migration URL), `58c7eb2` (S8 heading fix, routed from S11), `9cf97a2` (S11).
Gates at the boundary, all after the last edit:

- `vp check`: 0 errors.
- `vp run check`: 0 errors.
- `vp test --run`: 38 files, 259/259.
- `html-guard`: passing.
- `verify-workflows.mjs`: 12/12 clauses.
- Full Playwright on the build via `scripts/e2e.ts`: **46/46**.
- `verify-build.ts`: `runtime` (59 functions on nodejs24.x), `isr`, `media-isr`, and `js-budget` (151.7 KB gzip of 200 KB).
- `scripts/lighthouse.mjs`: passing. `/` scored 98–100 and `/projects/edge-dns-console` 98–100; LCP was 0.9–1.85 s depending on the run; CLS ≤ 0.002; TBT 0 ms.

Notes:

- **C114's proof is amended to `--project edge`.** Obscura has no sequential focus navigation and no `:focus-visible` (probed on a static page).
- **C113 found a real defect.** `/projects` went from the page `h1` straight to the card `h3`. It was routed to S8, which fixed it with a `headingLevel` prop: h2 on `/projects`, h3 on home.
- **The local Lighthouse gate ran without an avatar**, since the seed has none, so the LCP element is the headline. Re-measure with the real portrait in the deploy smoke checklist (`deploy-smoke.md` §4).
- **The backup workflow passes the passphrase via `--passphrase-fd 3`**, never on the command line.
- **`drizzle.config.ts` URL precedence:** an explicit `DIRECT_DATABASE_URL` comes first, then `.env`, then the ambient `DATABASE_URL`. This makes production migrations possible without letting a foreign shell `DATABASE_URL` win.
- I wrote `deploy-smoke.md`; it needs the owner's go-ahead.

## Stage 5 — audit round 1 (2026-12-14) — FAIL, 3 blockers

Auditor: a separate `reviewer` agent (`Stage5Audit`), read-only, over `385d249..HEAD` and every RF. The full report is the agent's output. It recomputed the Coverage join: all 44 RFs have checks, and every `-g`/`-t` filter matches its spec.

| Id   | Rank    | Finding                                                                                                                                                                                 | Owner           |
| ---- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| F-01 | blocker | ContactForm submits right after a token refresh; the server sees a token under 3 s old, so a real message is silently dropped as a bot. No-JS posts an empty token. C81's fake hides it | S7              |
| F-02 | blocker | `pathsFor` never revalidates the `__data.json` ISR twin, so client navigation stays stale after a publish. C53 pins the incomplete sets                                                 | S5              |
| F-03 | blocker | Vercel Analytics and Speed Insights are never injected; `window.va` is undefined, so all events are no-ops. C46 mocked the SDK                                                          | lead            |
| F-04 | major   | experience changes don't revalidate `/projects` (company on cards)                                                                                                                      | S5              |
| F-05 | major   | `<html lang>` doesn't follow a client-side locale switch                                                                                                                                | S8              |
| F-06 | major   | `/resume` offers no PDF download                                                                                                                                                        | S8              |
| F-07 | major   | live preview exists for projects only (1 of 6 kinds), against Q20 / RF-026                                                                                                              | S9              |
| F-08 | minor   | unpublishing or deleting an experience linked by published projects breaks the schema invariant                                                                                         | S5 (+ S9 toast) |
| F-09 | minor   | publish doesn't verify that MediaRef assets exist                                                                                                                                       | S5              |
| F-10 | minor   | expected 404s (unpublish, slug change) reported as revalidation failures                                                                                                                | S5              |
| F-11 | minor   | RF-009 "enforced in CI", but there is no CI workflow                                                                                                                                    | S11             |
| F-12 | minor   | `@sveltejs/kit` was `^3.2.0`, not exactly `3.5.2`                                                                                                                                       | lead            |
| F-13 | minor   | revalidation failures are not logged, although the Swept observability row claims they are                                                                                              | S5              |
| F-14 | nit     | LetterSpring is in first load and springs the whole greeting, not only the name                                                                                                         | S8              |

Questions, not acted on:

- **Q-1:** Obscura admin hydration. Probably an engine gap; no product defect found.
- **Q-2:** GitHub disables scheduled workflows on public repos after 60 days without activity. The repo has no remote yet; this goes on the deploy checklist.

Lead fixes:

- **F-03:** `src/routes/+layout.svelte` calls `inject()` and `injectSpeedInsights()` on mount (not the `/sveltekit` entries, which need the removed `$app/stores`). A `beforeSend` drops `/admin` traffic. The guard `src/routes/analytics.e2e.ts` asserts `window.va` and `window.si` are functions after hydration.
- **F-12:** Kit is pinned to `3.5.2`.

Remediation went back to the owning builders, which still have their slice context. The verdict goes to the orchestrator, never to a builder; builders received findings only.

## Stage 5 — remediation of round 1 (2026-12-14); verify round skipped at the owner's request

The owner said "no need for ef audit now", so no verify round ran. **The fixes below are proven by their own guards and the gates, not by an independent audit.** Status per finding:

| Id   | Status                | Fix and guard                                                                                                                                                                                                                                     | Commit               |
| ---- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| F-01 | fixed (self-reported) | `contactToken` is a `command`; the form waits out `MIN_FILL_MS`, refreshes hourly and renders only after hydration. Guard: a ContactForm browser spec with a fake endpoint that applies the real age rule; it fails 4/6 against the old component | `f836462`            |
| F-02 | fixed                 | `localizedPages()` adds every page's `__data.json` twin; C53 asserts the twins. The résumé revalidation in `admin-media.remote.ts` uses it too                                                                                                    | `df50673`            |
| F-03 | fixed                 | root layout `inject()` + `injectSpeedInsights()`; guard `analytics.e2e.ts` (`window.va`/`window.si`)                                                                                                                                              | `4b64832`            |
| F-04 | fixed                 | `pathsFor('experience')` includes `/projects`                                                                                                                                                                                                     | `df50673`            |
| F-05 | fixed                 | `[[lang=lang]]/+layout.svelte` syncs `documentElement.lang`; C92 asserts it after client-side switches                                                                                                                                            | `05c7502`            |
| F-06 | fixed                 | `resumeLocales` in `ResumeVM`; `/resume` renders `ResumeLinks`; C91 covers present and absent                                                                                                                                                     | `05c7502`            |
| F-07 | fixed                 | `PreviewPane` covers all six kinds; three new e2e tests (profile, experience, skill group)                                                                                                                                                        | `e7d87ee`            |
| F-08 | fixed                 | `linked_projects` refusal in the service, plus an admin toast; spec + e2e                                                                                                                                                                         | `df50673`, `e7d87ee` |
| F-09 | fixed                 | publish verifies MediaRef assets under `FOR SHARE`                                                                                                                                                                                                | `df50673`            |
| F-10 | fixed                 | `revalidate(paths, { gone })` accepts a 404 only on gone paths                                                                                                                                                                                    | `df50673`            |
| F-11 | fixed (unrun)         | `.github/workflows/ci.yml`; `verify-workflows.mjs` checks 13 clauses. **It has never run on GitHub Actions**                                                                                                                                      | `a1f78dd`            |
| F-12 | fixed                 | Kit pinned to `3.5.2`                                                                                                                                                                                                                             | `4b64832`            |
| F-13 | fixed                 | `revalidate()` logs failed paths once per call                                                                                                                                                                                                    | `df50673`            |
| F-14 | fixed                 | only the name springs; LetterSpring loads after idle                                                                                                                                                                                              | `05c7502`            |

Gates after the last edit:

- `vp check`: 0 errors. I fixed 3 spec lint errors and a JSDoc type error at the boundary.
- `vp run check`: 0 errors over 2715 files.
- `vp test --run`: 38 files, 270/270.
- `html-guard`: passing.
- `verify-workflows.mjs`: backup 12/12, ci 13/13.
- Full Playwright on the build: **51/51**.
- `verify-build.ts`: runtime (59 functions), isr, media-isr, and js-budget (**159.4 KB** gzip, up from 151.7 KB because of the analytics loaders and previews).
- Lighthouse: `/` perf 98 with **LCP 2013 ms** (budget 2500; earlier runs 0.9–1.85 s); the case study perf 100 with LCP 904 ms.

Boundary fix: `vite.config.ts` loads `.env` into `process.env` without overriding. Kit's remote transform in the browser test project failed with `env_invalid` on a cold cache, and `test-db` failed intermittently with "TEST_DATABASE_URL is not set". Explicit overrides (Playwright's `portfolio_e2e`, CI) still win.

Still open:

- **Q-1:** Obscura admin hydration. Probably an engine gap.
- **Q-2:** backup schedule keepalive if the repo becomes public.
- Both are in `deploy-smoke.md`, along with the audit's deploy-only checks.

## Polish batch (hero dock, metrics, carousel, cursor)

- **js-budget scope (deliberate):** the gate now sums the app entry plus the route nodes of `FIRST_LOAD_SOURCES` (root layout, `[[lang=lang]]` layout + page). The old union of every `isEntry` chunk counted all 32 route nodes, admin included (the testimonial editor preview pulls in the Carousel), and reported 208.8 KB. The real home first load is 112 KB gzip. The 200 KB limit is unchanged; admin is excluded on purpose.
- **RF-055 waiver:** `/api/github` is the one client fetch on the home page (live GitHub numbers, owner's request). Without `GITHUB_TOKEN` it answers 503 and the tiles are hidden; the client cancels the unread 503 body so the request closes.
