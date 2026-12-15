# portfolio-v1 — deployment smoke checklist

Everything here needs the owner's go-ahead. These are the items no local proof can cover, because they need real Vercel, Neon, GitHub, Resend or a public network. Run them once on the first production deploy, in order.

## 0. Provision (one-time)

- [ ] **Neon (Free) project, Postgres 17.** Copy the pooled URL into `DATABASE_URL` and the direct URL into `DIRECT_DATABASE_URL`.
- [ ] **Migrate from this machine:** `DIRECT_DATABASE_URL=<neon direct url> vpx drizzle-kit migrate`. An explicit `DIRECT_DATABASE_URL` overrides `.env`, while an ambient `DATABASE_URL` never does. Then run `vpx drizzle-kit check`.
- [ ] **Load the real content:** `vpx scripts/content-import.ts --database-url <neon direct url> --yes`. The database URL is the only setting it needs. It applies pending migrations, refuses if any entry exists, then publishes the profile, 10 roles, 11 case studies, education, 18 certifications, 8 skill groups and 3 testimonials with their media and OG images. A failure part-way deletes what that run created, so fix the cause and rerun. Publishing from this machine does not revalidate ISR, so if the site was deployed and visited before the import, sign in and press "Revalidate everything" on `/admin` (§1) afterwards. Then upload the EN and pt-BR résumé PDFs from `/admin/resume`; none are seeded.
- [ ] **GitHub OAuth app.**
  - Homepage `https://micaelcf.tech`.
  - Callback `https://micaelcf.tech/api/auth/callback/github`.
  - `OWNER_GITHUB_ID` = the numeric id from `https://api.github.com/users/<login>`.
- [ ] **Vercel project (Hobby).** Framework SvelteKit; build command `bun run build` (wuchale, then vp build); the Node runtime comes from the adapter (`nodejs24.x`).
  - Env (Production): `DATABASE_URL`, `DIRECT_DATABASE_URL`, `ORIGIN=https://micaelcf.tech`, `BETTER_AUTH_SECRET` (new, 32+ bytes), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `OWNER_GITHUB_ID`, `INTEGRATIONS_ENCRYPTION_KEY` (new, 32 bytes base64), `BYPASS_TOKEN` (new, 32+ chars), `GITHUB_TOKEN` (a token of the owner's GitHub account; see §2).
  - Never reuse the local `.env` secrets.
- [ ] **Domain** `micaelcf.tech`: DNS to Vercel; `www` redirects to the apex.
- [ ] **Deploy only from Vercel's Linux build**, never `vercel deploy --prebuilt` from Windows. The local output bundles only `@img/sharp-win32-x64`.
- [ ] **GitHub repo secrets for the backup workflow:** `DIRECT_DATABASE_URL`, `BACKUP_PASSPHRASE`. Store the passphrase in a password manager as well, because without it the dumps are unreadable.

## 1. Auth

- [ ] `/admin` without a session redirects to `/admin/login`. "Sign in with GitHub" as the owner lands on the dashboard.
- [ ] A **different** GitHub account is refused, and no row exists for it: `select count(*) from "user"` stays 1.
- [ ] Logout returns to `/admin/login`, and `/admin` redirects again.

## 2. Content, ISR and media

- [ ] Upload the avatar and a project cover. Upload must succeed, which proves sharp's Linux binary is bundled. The `/media/<hash>.avif` response has `cache-control` immutable.
- [ ] Enter the profile and one project in both locales, then publish.
  - `/` and `/pt` show them within seconds; no redeploy needed.
  - A second request shows `x-vercel-cache: HIT`.
- [ ] Edit the title and save without publishing: the public page is unchanged. Publish: it updates. A failed-path toast must not appear.
- [ ] Unpublish the project: `/projects/<slug>` returns 404 and the card leaves `/` and `/projects`.
- [ ] OG: `og:image` on the project page resolves to a 1200×630 PNG. The seed never generates OG images; production content gets them on publish.
- [ ] Unknown single segment: `/xyz` and `/wp-login.php` return 404 quickly, and two further requests do not show `x-vercel-cache: HIT` with a 200. The `lang` matcher rejects them before any DB read.
- [ ] Résumé: upload both PDFs. `/resume.pdf` and `/pt/resume.pdf` redirect 302 (`no-store`) to the right file.
- [ ] GitHub metrics: with `GITHUB_TOKEN` set on Vercel (Production), `curl -i https://micaelcf.tech/api/github` returns 200 with `{ "contributions", "publicRepos" }` and `cache-control: public, s-maxage=600, stale-while-revalidate=3600`. The contribution count matches "N contributions in the last year" on the GitHub profile. On `/`, the Now strip shows both GitHub tiles counting up.

## 3. Contact and integrations

- [ ] Integrations: save the Resend key and addresses. The page shows only `••••last4`, and "Test connection" reports ok.
- [ ] Submit the contact form. The message appears in `/admin/inbox` (marked notified) and the email arrives with `reply-to` = the sender.
- [ ] **Per-IP bucket:** submit once from Wi-Fi and once from mobile data, then check for two distinct `ip_hash` values: `select ip_hash, count(*) from contact_message group by 1`.
  - One shared `'unknown'` hash means `getClientAddress()` is failing behind Vercel, and the 3/h limit would lock the form for every visitor. Stop and fix before announcing.
- [ ] A fourth submission within an hour from the same network is refused with the localized rate-limit message.
- [ ] Optional: save an OpenAI-compatible integration and run "Translate to pt-BR" on one field.

## 4. Performance and analytics

- [ ] Lighthouse mobile on `https://micaelcf.tech/` and one case study: performance ≥ 90, LCP < 2.5 s, CLS < 0.05. Do this with the real avatar, which the local gate never had.
- [ ] Vercel Analytics shows page views and the `contact_submit` and `theme_toggle` events. Speed Insights receives data.

## 5. Backups

- [ ] Run `backup.yml` manually (`workflow_dispatch`) and download the artifact.
- [ ] Decrypt it with `gpg --decrypt`, then `pg_restore --list` it to confirm the dump is readable.

## 6. Added by the Stage 5 audit

- [ ] **Client navigation after publish (F-02).** Publish a title change, then without reloading navigate client-side (header nav, locale switch, card click). The new title must show, which proves the `__data.json` twins were revalidated.
- [ ] **Unpublished case study is really gone (F-10).** After an unpublish, `curl -I https://micaelcf.tech/projects/<slug>` and `…/__data.json` must not be a cached 200. This matters most for NDA work.
- [ ] **CI's first run (F-11).** Check that the runner has Chrome at `/usr/bin/google-chrome` and Edge for the browser unit tests, that Bun 1.4.5 installs, and that Lighthouse passes headless. If Chrome's sandbox fails, add a CI-only flag in `scripts/lighthouse.mjs`.
- [ ] **Backups on a public repo (Q-2).** GitHub disables scheduled workflows after 60 days of no activity. Either keep the repo private or add a keepalive.
- [ ] **LCP with the real portrait.** Local LCP on `/` reached 2.0 s without an avatar. Re-check on production with the real photo; the budget is < 2.5 s.
