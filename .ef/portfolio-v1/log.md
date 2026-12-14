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
