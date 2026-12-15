# S11 — accessibility, performance gate, backups · ~6 files · new

Owns: `src/routes/a11y.e2e.ts`, `scripts/lighthouse.mjs`, `.github/workflows/backup.yml`, `scripts/verify-workflows.mjs`
Reads: contract/bindings.md, contract/naming.md, contract/motion.md

Outcome: the a11y floor and the performance budget are enforced by runnable commands over the finished public site, with every signature moment enabled; the database has a weekly off-site dump.
Runs after waves 0–3; it fixes nothing in other slices' files — failures are reported to the lead, who routes them to the owning slice.

**C113** · RF-018 — axe-core reports 0 violations on `/`, `/projects`, `/projects/<slug>`, `/resume` and their pt-BR twins `/pt`, `/pt/projects`, `/pt/projects/<slug>`, `/pt/resume` in both `dark` and `light` themes (16 pages)
Proof: `bunx playwright test src/routes/a11y.e2e.ts --project edge`

**C114** · RF-018 — every interactive element on `/` is reachable by Tab in DOM order with a visible focus ring (computed `outline`/`box-shadow` non-none on `:focus-visible`)
Proof: `bunx playwright test src/routes/a11y.e2e.ts -g "keyboard" --project edge` (Obscura lacks sequential focus navigation and `:focus-visible`; amended in wave 4)

**C115** · RF-009 — Lighthouse (mobile preset, Edge via `chrome-launcher`) on `/` and `/projects/<slug>` of the production build: performance ≥ 90, LCP < 2500 ms, CLS < 0.05, TBT < 200 ms
Proof: `vp run build && vpx scripts/lighthouse.mjs`

**C116** · RF-009 — first-load JS for `/` (entry + its static imports, gzip) ≤ 200 KB, read from the client build manifest
Proof: `vp run build && node scripts/verify-build.ts js-budget`

**C117** · RF-042 — `.github/workflows/backup.yml` is valid YAML with a weekly `schedule.cron`, a `pg_dump` step reading `secrets.DIRECT_DATABASE_URL`, encryption of the dump with `secrets.BACKUP_PASSPHRASE`, and an upload-artifact step
Proof: `node scripts/verify-workflows.mjs`
