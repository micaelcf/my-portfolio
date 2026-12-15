# Scaffold baseline (verified 2026-12-14)

What the repo actually contains before portfolio-v1 work starts. Every line is grade A (read at the
cited path) unless marked otherwise.

## Toolchain

- Package manager is **bun 1.4.5** (`package.json` `devEngines.packageManager`, `bun.lock`), not npm
  as `AGENTS.md:4` claims (`.claude/CLAUDE.md` only imports it via `@../AGENTS.md`).
- Vite+ (`vite-plus` 1.4.0) wraps Vite/Vitest/Oxlint: `package.json` scripts call `vp dev|build|test|fmt|lint`.
- SvelteKit `^3.2.0`, Svelte `^5.57.3`, Tailwind `^4.3.5` via `@tailwindcss/vite`, TypeScript `^6`.
- Adapter: `@sveltejs/adapter-bun` (`vite.config.ts`). Portfolio-v1 Q4 replaces it with adapter-vercel.
- Tests: Vitest with two projects, `client` (browser/Playwright, `*.svelte.{test,spec}.ts`) and
  `server` (node, `*.{test,spec}.ts`) (`vite.config.ts` `test.projects`). Playwright e2e via `test:e2e`.
- Import aliases: `#lib` and `#lib/*` → `src/lib` (`package.json` `imports`).
- Env vars are declared with `defineEnvVars` in `src/env.ts` (`DATABASE_URL`, `ORIGIN`,
  `BETTER_AUTH_SECRET`) and read via `$app/env/private`.

## Data

- Drizzle ORM + `postgres` driver (`src/lib/server/db/index.ts`). Schema entry is
  `src/lib/server/db/schema.ts`, which re-exports the better-auth tables from `auth.schema.ts`.
- The only app table is the demo `task` table (`schema.ts:3`).
- Local DB via `compose.yaml` (postgres, user `root`, db `local`).

## Auth

- better-auth (`better-auth/minimal`) with the Drizzle adapter, `emailAndPassword: { enabled: true }`,
  and the `sveltekitCookies` plugin last (`src/lib/server/auth.ts`).
- `src/hooks.server.ts` sets `event.locals.session` / `event.locals.user` from `auth.api.getSession`.
- **Open sign-up:** `src/routes/demo/better-auth/login/+page.server.ts` exposes `signUpEmail`.
  Not safe to ship (portfolio-v1 Q5).

## UI

- `src/routes/+page.svelte` is the default welcome page. `+layout.svelte` renders `DemoLinks`.
- `src/routes/layout.css` only imports Tailwind. There are no design tokens and no theme handling
  in `src/app.html`.
- No component library, animation library or i18n library installed.
