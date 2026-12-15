# Bindings

Rules every slice follows. These are deltas on top of the repo as it stands. Grades are A unless noted.

## Toolchain facts

- The package manager is **bun 1.4.5** (`package.json` `devEngines`). `vp dev` and the tools run on **Node** managed by Vite+, not on Bun (`node_modules/vite-plus/docs/guide/env.md:3,9`).
- SvelteKit config lives **inside `vite.config.ts`**, in `sveltekit({...})`, within `lazyPlugins(() => [...])`. There is no `svelte.config.js`.
- Already enabled, keep them: `experimental: { remoteFunctions: true }` (`vite.config.ts:282`) and Svelte `compilerOptions.experimental.async: true` (`:279`).
- Pin `@sveltejs/kit` to an **exact** version (`"3.5.2"`). Remote functions are experimental and not covered by semver (`kit/types/index.d.ts:1753-1760`).

## Gate commands (run after the last edit of a slice)

| Purpose                                                | Command                                                  |
| ------------------------------------------------------ | -------------------------------------------------------- |
| format + lint + TS type check                          | `vp check`                                               |
| `.svelte` type check (`vp check` does not cover it, B) | `vp run check`                                           |
| unit tests, one file                                   | `vp test <path>`                                         |
| unit tests, all                                        | `vp test`                                                |
| e2e + axe                                              | `vp run test:e2e`                                        |
| production build                                       | `vp run build` (runs `wuchale && vp build`, see i18n.md) |

## Imports

- `$lib` is **removed** in Kit 3. Use `#lib/<path>.ts` with an explicit extension (e.g. `#lib/server/db/index.ts`). Never bare `#lib`: it maps to a non-existent `index.js`.
- Kit 3 modules:
  - `$app/env` exports `browser`, `dev`, `building` and `version`.
  - Env values come from `$app/env/private` and `$app/env/public`.
  - Hook types (`Handle`, `Reroute`, `ServerInit`, `sequence`) come from `@sveltejs/kit/hooks`.
  - Params come from `@sveltejs/kit/params`.
- Test imports come from `vite-plus/test` (lint rule `vite-plus/prefer-vite-plus-imports`).

## Env vars

Declare every variable in `src/env.ts` through `defineEnvVars`, and mirror it in `.env.example`. Any value that needs parsing gets a function `schema` (sync only).

| Name                                       | Schema                                  | Notes                                                           |
| ------------------------------------------ | --------------------------------------- | --------------------------------------------------------------- |
| `DATABASE_URL`                             | string                                  | Neon **pooled** (`-pooler`) URL, used at runtime                |
| `DIRECT_DATABASE_URL`                      | string                                  | Neon direct URL, used only by `drizzle.config.ts`               |
| `ORIGIN`                                   | URL                                     | `https://micaelcf.tech` in prod. Revalidation targets this host |
| `BETTER_AUTH_SECRET`                       | string ≥ 32                             | existing. Also the HKDF root for contact tokens and the IP hash |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | string                                  | OAuth app. Callback `{ORIGIN}/api/auth/callback/github`         |
| `OWNER_GITHUB_ID`                          | `/^[1-9]\d*$/` string                   | positive GitHub user id, compared as a string                   |
| `INTEGRATIONS_ENCRYPTION_KEY`              | base64 that decodes to exactly 32 bytes | AES-256-GCM master key                                          |
| `BYPASS_TOKEN`                             | string ≥ 32                             | Vercel ISR. Must be set in the **build** env                    |

## Validation

- **valibot** is the single validation library. It implements Standard Schema and plugs into remote `form`/`command`/`query` and `defineEnvVars`. Do not add zod.

## Server mutations

- Admin mutations and the contact form use **remote functions** from `$app/server` (`form`, `command`, `query`) with valibot schemas. Field errors go through `invalid(...)`, never `fail()`.
- Remote modules are named `*.remote.ts` and **must not live under any `server` directory** (`kit/src/messages/build-errors.js:684-690`). Location: `src/lib/remote/`.
- Endpoints that need `export const config` (for `maxDuration`, ISR) or streaming are `+server.ts` routes. Remote functions accept no per-route config.
- **Public pages never load data through remote `query`**: remote calls bypass ISR (adapter-vercel `index.js`). Public data comes only from `+page.server.ts` / `+layout.server.ts` `load`.

## Tests

- Node tests: `src/**/*.spec.ts` (`server` project). Browser tests: `src/**/*.svelte.spec.ts` (`client` project, Chromium). `expect.requireAssertions` is on.
- Copy `src/lib/vitest-examples/greet.spec.ts` and `Welcome.svelte.spec.ts`, then delete that folder in S-cleanup.
- Code that must behave the same in both runtimes, such as the Markdown parity test, is tested in **both** projects against one committed fixture.
- e2e lives in `src/**/*.e2e.ts` (Playwright, existing `src/routes/page.svelte.e2e.ts` pattern), with `@axe-core/playwright` on every public route in both themes.
- **Browsers (I2): no Playwright browser downloads, ever.** Never run `playwright install`.
  - **e2e default: Obscura** in Podman (`compose.yaml` service `obscura`, image `h4ckf0r0day/obscura`, `127.0.0.1:9223`, `--allow-private-network`). Tests import `test`/`expect` from `src/e2e/fixtures.ts`, which overrides the `browser` fixture with `chromium.connectOverCDP(OBSCURA_CDP_URL)`. `baseURL` is `http://host.containers.internal:4173` so the container can reach the preview server.
  - **Chromium-only APIs**: a test whose subject Obscura does not implement (View Transitions, clipboard, axe-core injection, compositor effects) is tagged `@chromium` in its title. The Playwright project `edge` runs only `@chromium` tests, using `channel: 'msedge'` (the Edge already installed), and the `obscura` project excludes them.
  - **Vitest browser project** (`*.svelte.spec.ts`): the playwright provider with `launchOptions: { channel: 'msedge' }`. Vitest cannot attach over CDP.
  - **Lighthouse** (C115): `chrome-launcher` pointed at the installed Edge.

## Lint

- `svelte/no-at-html-tags` is `error` (`vite.config.ts:123`). The **only** permitted `{@html}` is in `#lib/components/Prose.svelte`, with an inline disable comment. It renders the output of `renderMarkdown` and nothing else.
- `svelte/no-navigation-without-resolve` is `error`. Every link and `goto` goes through typed `resolve()` (see i18n.md for locale-aware links).

## Generated code

- `src/lib/server/db/auth.schema.ts` is generated by `vp run auth:schema`. Never hand-edit it. `DATABASE_URL` must be in `process.env` when it runs.
- Migrations: `drizzle-kit generate`, committed under `drizzle/`. Apply with `drizzle-kit migrate` against `DIRECT_DATABASE_URL`. No `push` outside local dev.
- wuchale outputs: commit `src/locales/*.po`. Gitignore `src/locales/.wuchale/` and the generated loader files.
