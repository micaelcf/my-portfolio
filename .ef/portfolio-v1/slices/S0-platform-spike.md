# S0 — platform skeleton + compatibility spike (lead) · ~25 files · new

Owns: `package.json`, `bun.lock`, `vite.config.ts`, `wuchale.config.js`, `compose.yaml`, `drizzle.config.ts`, `playwright.config.ts`, `.env.example`, `.gitignore`, `src/env.ts`, `src/app.d.ts`, `src/app.html`, `src/params.ts`, `src/hooks.server.ts`, `src/hooks.server.spec.ts`, `src/env.spec.ts`, `src/locales/**`, `src/lib/i18n/**`, `src/routes/+layout.svelte`, `src/routes/+page.svelte`, `src/routes/[[lang=lang]]/+layout.server.ts`, `src/routes/[[lang=lang]]/+layout.ts`, `src/routes/i18n.e2e.ts`, `src/routes/theme.e2e.ts`, `src/e2e/**`, `src/lib/motion/smoke.svelte.spec.ts`, `src/lib/motion/__smoke__/**`, `scripts/verify-build.ts`, `src/lib/index.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/i18n.md, contract/motion.md

Installs every dependency the feature needs (single owner of `package.json`), so no later slice edits it.
Deletes the root `src/routes/+page.svelte` (it would collide with `[[lang=lang]]/+page.svelte`) and strips `DemoLinks` from the root layout.
Bootstraps placeholder `src/routes/[[lang=lang]]/+page.svelte` and `+layout.svelte` for the spike. **S8 owns those two files** and replaces them in wave 3; S0 runs alone in wave 0, so there is no concurrent write.
`[[lang=lang]]/+layout.server.ts` (ISR `config` + `load`) stays lead-owned: later slices request changes in their report, and the lead applies them at the wave boundary.
Also sets up I2: an `obscura` service in `compose.yaml`, `src/e2e/fixtures.ts` (connectOverCDP), Playwright projects `obscura` and `edge` (`@chromium` tag), the Vitest browser provider on `channel: 'msedge'`, and `playwright install` removed from the scripts.
Outcome: the stack builds on Windows and produces Vercel output; `/` and `/pt` render per-locale SSR; hooks pipeline enforces auth/admin boundaries; theme has no flash. If C3–C5 fail → R1 fallback (Paraglide) before wave 1.

**C1** · RF-041 — `vp run build` emits `.vercel/output/functions/**/.vc-config.json` whose `runtime` is `nodejs24.x` for every function
Proof: `vp run build && node scripts/verify-build.ts runtime`

**C2** · RF-010 — the build output contains a prerender config for the `[[lang=lang]]` page with `expiration: false` and a `bypassToken`, so `/pt/...` is an ISR path
Proof: `vp run build && node scripts/verify-build.ts isr`

**C3** · RF-003 — SSR of `/` returns `<html lang="en">` and a translated marker string in English; `/pt` returns `<html lang="pt-BR">` and the pt-BR marker
Proof: `bunx playwright test src/routes/i18n.e2e.ts -g "ssr locale"`

**C4** · RF-003 — 20 concurrent requests alternating `/` and `/pt` each return only their own locale's marker
Proof: `bunx playwright test src/routes/i18n.e2e.ts -g "concurrent"`

**C5** · RF-041 — on Windows, `vp run build` (wuchale extraction first) exits 0 and leaves `git status --porcelain src/locales` empty when run twice
Proof: `vp run build && vp run build && git status --porcelain src/locales`

**C6** · RF-004 — with `localStorage.theme = 'light'` set before navigation, `document.documentElement.dataset.theme` is `'light'` at `DOMContentLoaded`; with nothing stored it is `'dark'`
Proof: `bunx playwright test src/routes/theme.e2e.ts -g "no flash"`

**C7** · RF-020 — the auth handle calls `getSession` for `/admin`, `/api/auth/x`, `/api/admin/x` and remote requests, and never for `/`, `/pt`, `/projects/a`, `/media/h.webp`
Proof: `vp test src/hooks.server.spec.ts -t "session scope"`

**C8** · RF-020 — anonymous `GET /admin/projects` gets 303 to `/admin/login`; `GET /admin/login` passes through
Proof: `vp test src/hooks.server.spec.ts -t "admin redirect"`

**C9** · RF-020 — anonymous `POST /api/admin/media` gets 401
Proof: `vp test src/hooks.server.spec.ts -t "api admin 401"`

**C10** · RF-008 — a component using `MotionDiv` (named import) and a Bits UI `Dialog` mounts in Chromium under Kit 3 and the dialog opens on trigger click
Proof: `vp test src/lib/motion/smoke.svelte.spec.ts`

**C11** · RF-041 — every env var in `contract/bindings.md` is declared in `src/env.ts`; `INTEGRATIONS_ENCRYPTION_KEY` that decodes to 31 bytes and `OWNER_GITHUB_ID = "abc"` are rejected by their schema functions
Proof: `vp test src/env.spec.ts -t "env schemas"`
