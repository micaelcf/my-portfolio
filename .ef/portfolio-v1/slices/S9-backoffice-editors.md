# S9 — backoffice shell, entry editors, preview, publish, translate · ~30 files · new

Owns: `src/routes/admin/+layout.svelte`, `src/routes/admin/+layout.server.ts`, `src/routes/admin/+page.svelte`, `src/routes/admin/+page.server.ts`, `src/routes/admin/projects/**`, `src/routes/admin/experiences/**`, `src/routes/admin/education/**`, `src/routes/admin/certifications/**`, `src/routes/admin/skills/**`, `src/routes/admin/testimonials/**`, `src/routes/admin/profile/**`, `src/routes/api/admin/translate/**`, `src/lib/components/admin/**`, `src/lib/remote/admin-content.remote.ts`, `src/lib/remote/admin-content.spec.ts`, `src/routes/admin.e2e.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/signatures.md, contract/i18n.md, contract/motion.md, contract/content-rendering.md

Outcome: the owner edits every content kind with EN | pt-BR side by side, sees completeness per locale, previews the real public components live, and saves/publishes/unpublishes/discards under the gate. Backoffice chrome is EN-only, built on Bits UI + S4 primitives, toasts via `svelte-sonner`. A media picker dialog consumes S10's list API through `src/lib/remote/admin-media.remote.ts` signatures (S10 owns it); render it from the contract, never edit it.
Admin e2e authenticates with the cookie in `.data/e2e-session.json` from the seed.

**C97** · RF-020 — every export of `admin-content.remote.ts`, invoked with no `locals.user`, rejects with status 401
Proof: `vp test src/lib/remote/admin-content.spec.ts -t "owner only"`

**C98** · RF-023 — the project editor shows EN and pt-BR inputs side by side for each localized field; after filling only EN fields, the pt-BR badge reads the exact count of missing pt-BR fields from `completeness()`
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "bilingual badges"`

**C99** · RF-025 — publishing an entry with missing pt-BR fields shows an error toast listing those field paths and the public `/projects` still lacks it
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "publish gate"`

**C100** · RF-024 — editing a published project's title and saving shows "Unpublished changes"; `/projects/<slug>` still shows the old title until Publish, then the new one after revalidation (dev: no ISR, fresh SSR)
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "working copy"`

**C101** · RF-024 — the diff panel lists exactly the changed field paths versus published; Discard restores the published values in the form
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "diff discard"`

**C102** · RF-026 — typing in the EN title updates the preview pane's public `ProjectPage` heading without saving (no network mutation); toggling preview locale shows the pt-BR title
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "live preview"`

**C103** · RF-022 — the profile editor saves an IANA timezone chosen from the list and an avatar chosen in the media picker; invalid timezone `Mars/Base` is refused
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "profile"`

**C104** · RF-033 — the dashboard shows the unread inbox count, a stale-résumé warning per stale locale, entries with unpublished changes, and "Revalidate everything" calls `revalidateAll` (reported paths)
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "dashboard"`

**C105** · RF-032 — `POST /api/admin/translate` with `{ text, kind }` calls `{baseUrl}/chat/completions` with the configured model and returns `{ text }`; upstream 500 → 502 whose body contains neither the API key nor the upstream body; an empty or whitespace-only completion → 502; no integration → 409; no session → 401
Proof: `vp test src/routes/api/admin/translate/server.spec.ts`

**C106** · RF-032 — clicking "Translate to pt-BR" on a field fills only that pt-BR input with the response and performs no save request
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "translate draft"`

**C107** · RF-021 — reordering projects by drag (or move buttons) persists `position` and the public `/projects` order follows
Proof: `bunx playwright test src/routes/admin.e2e.ts -g "reorder"`
