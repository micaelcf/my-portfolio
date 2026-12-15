# Grill decisions — portfolio-v1 (2026-12-14)

> **Authority.** This document wins wherever the RFC or PRD written from it disagree. Amend it via the
> amendment protocol; never silently diverge downstream.

- **Altitude:** product (Stage 1). No doc set existed.
- **Scale:** `standard` — forced by a persisted schema, authentication, and new dependencies. One repo,
  so not `multi`. Gives up only cross-repo contract drift detection (no second repo exists).
- **Status:** CLOSED. 22 decisions, 0 blocking open questions. One design question is routed to a prototype (§4).
- **Next stage:** `/ef:feature-docs` was skipped at the owner's request, so this document stands in for the RFC and PRD. Stage 3 is done: the contract is at `.ef/portfolio-v1/` and the amendments are listed below. Next: `ef-prototype` for Q-D1, then `/ef:implement`.

---

## 1. Closed decisions

### Q1 — Who must the site convince, and of what?

**Decision.** Primary reader is hiring managers/recruiters for full-stack / software-engineer roles: content-first, scannable in <60 s; motion demonstrates craft but never gates content, with playful effects confined to ~~1–2~~ **3** signature moments (amended by Q17).

**Why.**

1. The references split into content-first marketing sites (Vercel, Better Stack, Ferndesk) and toy showcases (FeralUI, reactbits); the audience decides which family governs.
2. Generalist recruiters bounce on delayed or heavy pages; restraint protects the primary reader.
3. Sets the animation budget and the content model (outcome-oriented project fields) for every later decision.

**Evidence.** B — reference pages read (feralui.dev self-describes as "playful, physics-driven… whimsy"; ferndesk.com is dense, content-first); recruiter scan-time is base-rate reasoning, not measured.
**Dissent.** For a frontend/design-engineer pitch the site itself is the strongest project, and restraint hides that craft.
**Riskiest assumption.** The job search targets generalist full-stack roles rather than design-engineering roles.
**Test.** List the last 10 job descriptions you would apply to; count how many are frontend/design-engineer-titled.
**Would reopen if.** More than half of target roles are frontend/design-engineer positions.

### Q2 — Where does content live?

**Decision.** Postgres behind an authenticated backoffice inside this SvelteKit app, hosted on the **Neon Free** plan.

**Why.**

1. Explicit requirement for "proper backoffice screens"; edit from anywhere, publish without redeploy.
2. Scaffold already ships Drizzle + Postgres + better-auth (`src/lib/server/db/index.ts`, `src/lib/server/auth.ts`).
3. Neon Free (1 GB storage, 100 CU-h, 5 GB egress/month) comfortably fits a single-author portfolio.
4. Same model serves the future articles workflow (drafts, scheduling).

**Evidence.** A — Neon FAQ "free-plan-limits-and-quotas" (updated 2026-12-07): 1 GB storage, 100 CU-hours, 5 GB egress; scale-to-zero after 5 min, cannot be disabled on Free.
**Dissent.** Git-backed content is versioned, free, fully prerenderable, and has no DB, backups or login surface to defend.
**Riskiest assumption.** Neon Free quotas (esp. 5 GB egress, scale-to-zero) stay sufficient for portfolio traffic.
**Test.** After launch, read Neon's usage dashboard at day 7 and extrapolate the month.
**Would reopen if.** Monthly egress or CU-hours exceed 50% of quota, or Neon changes Free plan terms.

### Q3 — How are images stored and served?

**Decision.** Images stored in Postgres (`bytea`), processed on upload: re-encoded to AVIF/WebP at 3 widths (e.g. 640/1280/1920), EXIF stripped; served from `/media/<content-hash>` with `Cache-Control: public, max-age=31536000, immutable`.

**Why.**

1. Owner's call: single user, ~30–80 images, one fewer service and credential; backups cover everything.
2. Raw 2–5 MB uploads would exhaust 5 GB egress at ~1.5k project views; processing + immutable caching cuts that by an order of magnitude.
3. `@sveltejs/enhanced-img` only optimizes build-time imported assets, so runtime uploads need their own pipeline.

**Evidence.** B — egress arithmetic from Neon's A-grade quota; enhanced-img build-time-only behaviour is documented framework behaviour (B, not re-read this session).
**Dissent.** Cloudflare R2 (10 GB free, zero egress fees) removes images from Neon's quota entirely at the cost of one more account.
**Riskiest assumption.** Edge caching (Q4) absorbs nearly all image reads so Neon egress stays small.
**Test.** Load a project page twice from two regions; confirm the second hit returns an edge-cache HIT header and no Neon query.
**Would reopen if.** Monthly Neon egress exceeds 2.5 GB.

### Q4 — Where does the app run in production?

**Decision.** Vercel Hobby with `@sveltejs/adapter-vercel` (replacing `adapter-bun`). Public pages use ISR, revalidated on demand when content is published from the backoffice; `/media` responses are edge-cached; the backoffice downscales images client-side before upload to stay under the ~4.5 MB serverless request body cap.

**Why.**

1. Neon scale-to-zero means DB-per-request public pages pay a wake-up on first hit after idle; ISR keeps visitors off the DB.
2. Edge caching of immutable `/media` protects the Neon egress quota (Q3).
3. Free for personal, non-commercial use; zero ops.
4. sharp runs on Vercel Node functions (rules out Cloudflare Workers, where native sharp cannot run).

**Evidence.** B — scaffold uses `adapter-bun` (A, `vite.config.ts`); Neon scale-to-zero (A); Vercel ISR, 4.5 MB body limit and sharp support are known platform behaviour, not re-verified this session (B).
**Dissent.** A ~$5/mo Bun container keeps the scaffolded adapter, has no upload cap, and avoids platform coupling — at the cost of hand-written caching, TLS/CDN and deploy pipeline.
**Riskiest assumption.** `adapter-vercel` supports ISR with on-demand revalidation for the installed SvelteKit 3.x.
**Test.** Deploy a throwaway route with `config.isr` and trigger revalidation via the bypass token; confirm fresh content without redeploy.
**Would reopen if.** adapter-vercel ISR/on-demand revalidation is unsupported or broken on SvelteKit 3.x, or Hobby terms exclude this use.
**Supersedes.** Scaffolded `adapter-bun` choice.

### Q5 — How does the owner, and only the owner, access the backoffice?

**Decision.** GitHub OAuth only via better-auth; sign-up disabled; access allowlisted by the owner's immutable numeric GitHub user ID from an env var. Email+password and the demo routes are removed.

**Why.**

1. Scaffold enables email+password and exposes a public `signUpEmail` action — anyone could register.
2. No passwords stored, no reset flow, GitHub 2FA protects the account.
3. Numeric ID cannot be hijacked by a username change.

**Evidence.** A — `src/lib/server/auth.ts:12` (`emailAndPassword: { enabled: true }`), `src/routes/demo/better-auth/login/+page.server.ts` (`signUpEmail` action).
**Dissent.** Password + TOTP avoids dependency on a third-party identity provider.
**Riskiest assumption.** The owner retains access to that GitHub account long-term.
**Test.** Sign in with a second GitHub account; confirm it is rejected before any session or user row is created.
**Would reopen if.** Losing GitHub access becomes a realistic risk, or a second editor is ever needed.
**Supersedes.** Scaffolded email+password auth and demo sign-up.

### Q6 — What language(s) is the content in?

**Decision.** Bilingual: English + pt-BR. UI strings are handled by **wuchale** (compile-time extraction into `.po` catalogs). Database content uses translatable fields per locale, edited side by side in the backoffice. Locale routing ships with `hreflang`.

**Why.**

1. Owner's call: targeting both Brazilian and international employers.
2. Adding a second locale later is a schema migration plus a bulk translation; deciding now is the cheaper one-way door.
3. wuchale extracts UI copy from plain Svelte markup with no wrapper calls, so templates stay clean (owner's chosen tool).

**Evidence.** B. wuchale docs (wuchale.dev, "How it works" and the Svelte adapter) describe compile-time extraction from `.svelte`/`.svelte.ts` source. **It covers only strings written in source code, not DB content**, so DB fields need their own per-locale storage. Not prototyped in this repo (C for compatibility with SvelteKit 3.x and Vite+).
**Dissent.** English only halves the content work forever, and Brazilian tech recruiters read English.
**Riskiest assumption.** wuchale's Svelte adapter works with SvelteKit 3.x on the Vite+ (Rolldown) toolchain.
**Test.** Add wuchale to the scaffold, extract `+page.svelte`, build with `vp build`, and switch locale at runtime.
**Would reopen if.** wuchale fails to build or extract under SvelteKit 3 / Vite+ (fallback: Paraglide), or the owner stops maintaining pt-BR content.

### Q7 — What happens when an item lacks its pt-BR (or EN) translation?

**Decision.** Publish gate: an item can't be published until every required field is filled in both locales, and the backoffice shows a per-locale completeness badge. The backoffice also gets an "auto-translate EN → pt-BR draft" action backed by a **generic OpenAI-compatible integration** (base URL, API key, model) configured from the backoffice. Its output only fills draft fields for review and never publishes.

**Why.**

1. Mixed-language pages look broken to the visitor, not "in progress".
2. Both locales stay identical in structure, so ordering, counts and `hreflang` pairs always match.
3. The LLM draft removes most of the cost of the gate (the double writing) without giving up human review.
4. An OpenAI-compatible base URL means any provider works (OpenAI, OpenRouter, Groq, a local Ollama) with no vendor lock-in.

**Evidence.** B. Product reasoning. The integration requirement came directly from the owner.
**Dissent.** An English fallback lets a new project ship the same day, and the gate turns translation into a blocker.
**Riskiest assumption.** The owner will accept the translation step on every publish instead of letting items sit as drafts.
**Constraint (Q4).** The translate call runs **one field at a time** (streamed when the provider supports it) with an explicit `maxDuration` on the endpoint. That keeps a long case study inside Vercel Hobby's function timeout instead of sending one request for the whole document.
**Test.** After a month, count the items sitting unpublished because of a missing translation.
**Would reopen if.** Any finished item stays unpublished for more than 7 days only because a locale is incomplete.

### Q8 — What is the public site's information architecture?

**Decision.** Hybrid. Home is a scroll narrative (hero → selected projects → experience timeline → skills → contact), with deep pages at `/projects`, `/projects/[slug]` (case study, own OG image) and `/resume`. Every page exists under both locales.

**Why.**

1. A recruiter (Q1) gets the whole story in a single scroll without clicking around.
2. Each project gets a stable URL that can be linked from a CV or LinkedIn and indexed.
3. The scroll narrative gives the 1–2 signature moments a natural home (the hero, transitions between sections).

**Evidence.** B. Follows from Q1. Standard portfolio IA reasoning, not user-tested.
**Dissent.** A single page is the fastest to build and the most cohesive to animate.
**Riskiest assumption.** Recruiters open case-study pages at all, rather than reading only the home page.
**Test.** After launch, compare `/projects/[slug]` views with home views in analytics.
**Would reopen if.** Case-study pages get under 5% of home-page views after three months (collapse them into expandable home sections).

### Q9 — What performance budget must motion fit inside, and with what library?

**Decision.** Moderate budget, enforced in CI on the home page using the mobile profile: Lighthouse Performance ≥ 90, LCP < 2.5 s, CLS < 0.05, INP < 200 ms, first-load JS ≤ 200 KB gzip. The animation library is **`@humanspeak/svelte-motion`** (Framer Motion API for Svelte 5, MIT), loaded through `LazyMotion` / tree-shaken imports. Heavy effects (WebGL/canvas, such as the blob cursor) load lazily after idle, only on `pointer: fine` devices. Every effect respects `prefers-reduced-motion` (through `MotionConfig reducedMotion="user"`).

**Why.**

1. Owner's call: a declarative Framer-Motion-style API (gestures, `AnimatePresence`, layout/`layoutId`, `useScroll`) matches how the React references were built, so porting them is closer to translation than reinvention.
2. A numeric budget is the only thing that stops "one more effect" creep. The moderate tier leaves room for the library.
3. Lazy-loading the heavy effects keeps them off the LCP path for the Q1 recruiter on mobile.

**Evidence.** B. `motion.svelte.page/llms.txt` documents the API surface, `LazyMotion`, tree shaking, `useReducedMotion` and the dependency on `motion`/`motion-dom` ^12.40. The real gzip cost of the components actually used is **not measured** (C).
**Dissent.** Svelte's built-in `Spring`/`Tween`, transitions, CSS and View Transitions cover most micro-interactions at zero bundle cost, and that would allow the stricter 95 / 120 KB budget.
**Riskiest assumption.** svelte-motion, plus the components the home page uses, fits inside 200 KB of first-load JS alongside wuchale's runtime and SvelteKit.
**Test.** (1) Build a home page skeleton using `motion.div`, `AnimatePresence` and `useScroll`, run `vp build`, and read the gzip size of the entry chunks. (2) Put a `motion.div` with `initial`/`animate` on an SSR/ISR page and check for a hydration flash, then measure CLS. SSR'd `initial` styles are the usual way this breaks.
**Would reopen if.** First-load JS goes over 200 KB with motion included, SSR `initial` styles cause visible flash or CLS ≥ 0.05, or the library stops supporting the installed Svelte 5 version.
**Note on APIs.** `LazyMotion`, `MotionConfig` and `useReducedMotionConfig` are listed in the library's docs index (A). The exact `reducedMotion="user"` prop shape hasn't been read yet (C). Confirm it against `motion.svelte.page/docs/motion-config.md` in Stage 3.

### Q10 — What theme does a first-time visitor see?

**Decision.** Dark by default for everyone, whatever their OS preference. A light/dark toggle is persisted in `localStorage` and applied by a blocking inline `<head>` script before first paint. Design starts dark; light is a fully polished variant built on the same tokens.

**Why.**

1. Owner's call: a dark-first identity is part of the brand.
2. ISR (Q4) serves the same cached HTML to everyone, so the theme can't be resolved on the server per visitor without splitting the cache. Resolving it client-side in the head script avoids that.
3. Two explicit states (not three) means half the theme QA matrix.

**Evidence.** A for the current state: `src/app.html` has no theme handling. B for the reasoning about ISR and theme interaction.
**Dissent.** Following `prefers-color-scheme` respects visitors who chose light mode at the OS level.
**Riskiest assumption.** Light-OS visitors don't find a dark default off-putting enough to leave.
**Test.** In analytics, track how often first-time visitors use the toggle. A high dark→light rate means the default is fighting visitors.
**Would reopen if.** More than 25% of first sessions switch to light.

### Q11 — Where does the downloadable resume PDF come from?

**Decision.** You upload one PDF per locale (EN, pt-BR) through the backoffice. It's stored in Postgres like other media (no image processing), served from an immutable, content-hashed URL, with a stable alias `/resume.pdf` (and `/pt/resume.pdf`) that redirects to the current hash. The `/resume` page renders the DB-backed content. The PDF is a separate artifact that you design yourself.

**Why.**

1. Owner's call: full control over the PDF's design in your own tool.
2. Avoids a server-side PDF rendering path (headless Chromium on Vercel is heavy).
3. A stable alias URL lets recruiters share one link that always points at the newest version.

**Evidence.** B. Product reasoning. The heavy-Chromium point is a known platform constraint (B).
**Dissent.** Generating the PDF from the DB keeps a single source of truth, so the PDF and the site can never drift apart.
**Size limit.** PDFs can't be downscaled in the browser the way images are, so uploads are capped at **≤ 4 MB**, enforced on both client and server to stay under Vercel's ~4.5 MB request limit (Q4). The bytes live in Postgres `bytea` and count toward Neon storage and egress. They're served with immutable caching so CDN cache hits don't add Neon egress.
**Riskiest assumption.** You re-export and re-upload both PDFs whenever experiences or skills change. If you don't, the HTML `/resume` page (from the DB) and the PDF drift apart.
**Test.** The backoffice compares each PDF's upload date with the latest edit to experience/skills/education and flags it "possibly stale" (see Decisions taken by the interviewer).
**Would reopen if.** The PDF and the site are found disagreeing on a date or title.

### Q12 — How does a recruiter contact the owner?

**Decision.** Direct links come first: email (copy-to-clipboard with a micro-interaction, plus `mailto:`), LinkedIn and GitHub, all editable from the backoffice. A **contact form** sits below them as a secondary channel, with full validation: one schema shared by client and server, length caps, email format, required fields and per-locale error messages.

**Why.**

1. Recruiters mostly use email or LinkedIn, so the links are the fast path.
2. Owner's call: a form as well, for visitors who prefer it.
3. Validation runs on the server no matter what the client checks, because the endpoint is public input.

**Evidence.** A: no mail dependency in `package.json` and no mail env var in `src/env.ts`. B: the channel reasoning.
**Dissent.** Links alone mean no public endpoint, no spam surface and no extra provider.
**Riskiest assumption.** The form's spam protection keeps junk low enough that real messages aren't buried.
**Test.** Count spam vs real messages in the inbox after 30 days.
**Would reopen if.** Spam is more than 50% of messages after protection is in place, or the form gets no real messages in 6 months (then remove it).

### Q13 — Where does a contact submission go?

**Decision.** It's stored in the DB first, then a notification email goes out via **Resend** (`Reply-To` set to the sender's address). If the email fails, the message stays saved and is flagged `notified=false`. A backoffice inbox lists messages with read/archive/delete actions. The Resend API key is managed as an encrypted integration, the same way as the AI integration (see Decisions taken by the interviewer).

**Why.**

1. Saving first means a provider outage never loses a message.
2. The email notification means a recruiter doesn't wait for your next backoffice login.
3. `Reply-To` lets you reply from your normal mail client.

**Evidence.** B: Resend free tier is 3,000 emails/month (known provider terms, not re-verified this session).
**Dissent.** A DB-only inbox needs no provider, no DNS setup and no extra secret.
**Riskiest assumption.** You can verify a sending domain (SPF/DKIM DNS records) for Resend.
**Test.** Add the domain in Resend and confirm the DNS records verify before Stage 4.
**Would reopen if.** You don't own a domain you can add DNS records to.

### Q14 — What protects the public contact endpoint from bots?

**Decision.** No CAPTCHA. Instead: a honeypot field, a minimum fill time (~3 s, measured from a server-signed render timestamp so it can't be forged on the client), a Postgres-backed rate limit of 3 submissions per hour per salted IP hash, and a global cap of 50 per day. Past the cap, messages are still stored but email notifications pause. Rejected bot submissions get a generic success response so bots can't tune against the checks.

**Why.**

1. Owner's call: no third-party script and no visitor-IP sharing with Cloudflare.
2. Vercel serverless keeps no memory between invocations, so the rate-limit counter has to live in Postgres.
3. The global cap protects the Resend free tier (Q13) even if per-IP limits are bypassed by rotating IPs.

**Evidence.** C: a personal portfolio is a low-value target, so naive bots dominate. Base-rate reasoning, not measured.
**Dissent.** Turnstile also stops targeted and headless bots, at ~10 KB lazy-loaded and one more account.
**Riskiest assumption.** Spam comes from naive form-filling bots, not from headless browsers.
**Test.** Log honeypot and fill-time rejections. After 30 days compare rejected vs accepted spam.
**Would reopen if.** Accepted spam goes above 5 per week (then add Turnstile, already scoped as the alternative).

### Q15 — What format is long-form content written in?

**Decision.** Markdown (GFM), stored as `text` per locale and edited in a split editor with live preview. It's rendered on the server through remark → rehype → `rehype-sanitize`, with Shiki for code highlighting. Images come from the media library as `/media/<hash>` references, and custom blocks use a small directive syntax (`:::callout`). The same format will carry the future technical articles.

**Why.**

1. Rendering happens on the server inside ISR (Q4), so parser and highlighter cost never reaches visitors.
2. Plain text is easy to diff, back up and translate. LLMs keep Markdown structure intact (Q7).
3. The sanitized pipeline closes off XSS even though the only author is trusted, which matters if the admin session is ever stolen.
4. MDX/mdsvex compiles code, so it can't safely render DB content at runtime (contradicts Q2).

**Evidence.** B: known library behaviour. Q2 is the constraint that rules out mdsvex (A, by decision).
**Dissent.** A Tiptap block editor gives WYSIWYG and typed custom blocks without learning any syntax.
**Riskiest assumption.** Directives cover every rich embed the case studies need.
**Test.** Write one real case study in Markdown before building the editor and list any constructs it can't express.
**Would reopen if.** Case studies need interactive embeds (live demos) that directives can't express cleanly.

### Q16 — How do projects relate to experiences, and how is confidential work shown?

**Decision.** A project can optionally belong to an experience (nullable FK). It then shows "built at Company X" with cross-links in both directions. Each project has a visibility mode: `public` (links and screenshots) or `confidential` (no links, an abstract or diagram cover, and the company can be anonymised with a per-locale descriptor such as "a fintech scale-up"). Base project fields: slug, title, pitch, role, period, stack tags, outcome metrics (label + value), links, cover + gallery, Markdown case study, featured flag, manual order, publish state. Experience fields: company, logo, title, period, location/remote, summary, highlights, stack.

**Why.**

1. Most strong professional work is under NDA, and the confidential mode lets it be featured honestly.
2. Linking turns a project into evidence for the matching role on the timeline, which a recruiter can verify (Q1).
3. Outcome metrics are what a hiring manager actually scans for.

**Evidence.** B: base-rate reasoning about NDA work. The field list is a proposal, to be finalised against the contract in Stage 3.
**Dissent.** Independent models are simpler, with no FK and only one card variant.
**Riskiest assumption.** A confidential case study, with no screenshots and no links, still reads as credible.
**Test.** Write one confidential case study and show it to an engineer friend. Ask whether they believe it.
**Would reopen if.** No project ends up using confidential mode after launch (then remove the variant).

### Q17 — Which signature moments carry the gooey, organic identity?

**Decision.** Three signature moments:

1. **Gooey/metaball hero**: blobs that merge behind the name and react to the pointer, with ambient drift on touch devices and a static fallback under reduced motion.
2. **Liquid page transitions**: a project card morphs into its case-study header (View Transitions + `layoutId`) with a gooey edge.
3. **Ink blob cursor (scoped)**: drawn on top of the native cursor, never replacing it. It's active only over the hero and section headings, and fades to the native cursor over body text, links, inputs and the whole backoffice. Desktop `pointer: fine` only. It never renders under reduced motion. It pauses while the tab is hidden, and a persisted footer toggle turns it off.

Everything else stays at micro-interaction level: hover springs, magnetic buttons, staggered in-view reveals, `layoutId` tab indicators, and the copy-email feedback.

**Why.**

1. The hero and the morph each run once per view or navigation, so they never compete with reading.
2. Scoping the cursor addresses the one moment that stays on screen during reading, without losing the owner's strongest reference.
3. Lazy, `pointer: fine`-only loading keeps WebGL off mobile and off the LCP path (Q9).

**Evidence.** B: interaction reasoning. The cursor reference URL uses `hideCursor=false`, i.e. it adds to the native cursor (A, from the reference URL's query string).
**Dissent.** A third persistent effect dilutes the "concise, professional" brief, and two moments read as more confident restraint.
**Per-moment budget.** Hero and cursor load lazily after idle and share **one WebGL context at most**: if the hero is a shader, the cursor draws into the same canvas or a 2D canvas. The SVG goo filter is limited to a bounded hero area, never full-viewport, because large filtered areas are expensive to paint on mobile. The page morph uses View Transitions and needs no extra library chunk.
**Riskiest assumption.** The hero and the cursor can share the GPU on low-end laptops without dropping frames.
**Test.** Run both together on a 4× CPU-throttled Chrome profile and record frame times. The target is ≥ 55 fps while scrolling the hero. The CI Lighthouse run (Q9) also runs with all three moments enabled, not with them stubbed.
**Would reopen if.** Frame times regress below 50 fps on the throttled profile, or INP goes over 200 ms with the cursor active.
**Supersedes.** Q1's "1–2 signature moments" cap.

### Q18 — Do we measure visitors, and with what?

**Decision.** Vercel Web Analytics plus Speed Insights. Both are cookieless, so no consent banner is needed. Page views carry the main signal. Custom events (theme toggle, resume PDF download, contact submit, cursor toggle) are added up to the Hobby quota.

**Why.**

1. Gives the Q1, Q8 and Q10 reopen conditions real data.
2. Speed Insights reports real-user Core Web Vitals, which shows whether the Q9 budget holds outside CI.
3. About 1 KB of script and no cookies, so it doesn't strain the Q9 budget or create LGPD/GDPR consent work.

**Evidence.** B: Vercel product behaviour as known, with Hobby custom-event limits not re-verified this session (C on the exact quota).
**Dissent.** First-party analytics in Postgres avoids vendor lock-in and keeps raw data forever.
**Riskiest assumption.** The Hobby custom-event quota covers the four events above at portfolio traffic.
**Test.** Check the quota in Vercel's dashboard after enabling it, and compare it against expected monthly events.
**Would reopen if.** Custom events are unavailable on Hobby (in that case, track the toggle and download through page-view proxies or the first-party beacon).

### Q19 — What are the backoffice screens built on?

**Decision.** **Bits UI** headless primitives (Dialog, Combobox, Select, Tabs, Toast, etc.), styled end to end in-house with Tailwind 4 and the same design tokens as the public site. No shadcn-svelte layer. The backoffice is dark-first, with svelte-motion micro-interactions.

**Why.**

1. Owner's call: own the customization end to end, with no borrowed visual identity.
2. Bits UI provides the hard, accessible parts (focus traps, keyboard navigation, ARIA) without imposing a look.
3. Shared tokens mean one design language across the public site and the backoffice.

**Evidence.** B: Bits UI is the headless layer under shadcn-svelte, from known library structure. Svelte 5 / SvelteKit 3 compatibility not verified this session (C).
**Dissent.** shadcn-svelte gives about 20 styled components on day one and saves building the visual layer for screens only the owner sees.
**Riskiest assumption.** The current Bits UI release supports the installed Svelte 5 / SvelteKit 3.
**Test.** Install `bits-ui`, render one Dialog and one Combobox, then run `npm run check` and `vp build`.
**Would reopen if.** Bits UI is incompatible with SvelteKit 3 (fallback: Melt UI).

### Q20 — How does the owner preview content in the real design before it goes live?

**Decision.** Preview runs live in the browser inside the backoffice editor: a preview pane renders the **actual public page components** from the unsaved form state, in either locale, with no preview route and no server round trip. To make that possible, public page components are pure presentational components driven by props, and the Markdown pipeline (Q15) is one isomorphic module used on the server for ISR and in the browser for preview.

**Why.**

1. Owner's call: instant feedback, no separate preview page.
2. No preview mode means public loaders never branch on draft vs published, which keeps the ISR path simple.
3. Shared components guarantee that the preview matches production.

**Evidence.** B: architectural reasoning. Running remark/rehype/Shiki in the browser is feasible but heavy (C on bundle size). It only loads in the backoffice, so it doesn't touch the public Q9 budget.
**Dissent.** A server-rendered preview route also shows ISR-only behaviour (OG tags, real page transitions, sanitizer output exactly as the server produces it).
**Riskiest assumption.** The Markdown + sanitize + Shiki pipeline produces identical HTML on the server and in the browser.
**Test.** A unit test renders a fixture case study through both runtimes (node and browser projects in the existing vitest config) and asserts the HTML is equal.
**Would reopen if.** Server and browser output diverge in a way that can't be fixed with configuration.

### Q21 — Do saved edits to a published item go live immediately?

**Decision.** No. Each item has a working copy and a published snapshot. "Save" writes only the working copy. "Publish" runs the Q7 completeness gate on the working copy, copies it to the published snapshot, and triggers on-demand ISR revalidation of the affected routes (item page, lists, home, both locales). Public loaders read only published snapshots. The editor shows an "unpublished changes" state with discard and a field-level diff against the published version. "Unpublish" removes the snapshot and revalidates.

**Why.**

1. A safe place to park unfinished edits (e.g. pt-BR half translated) on live items.
2. Fits the Q7 gate, which applies at publish, never at save.
3. Gives one explicit trigger point for revalidation (Q4).

**Evidence.** B: standard CMS pattern. Follows from Q4, Q7 and Q20.
**Dissent.** Save = publish removes the snapshot storage and the diff UI, and in-browser preview already covers "see before it's live".
**Riskiest assumption.** Revalidating every affected route on each publish stays within Vercel Hobby's function and revalidation limits.
**Test.** Publish one project and count the revalidation calls and function invocations in the Vercel logs. Revalidation uses the ISR bypass token and must hit every affected path in **both locales** (`/`, `/pt`, `/projects`, `/pt/projects`, `/projects/<slug>`, `/pt/projects/<slug>`, and the linked experience on home). A missed locale path means stale content.
**Would reopen if.** Hobby limits throttle revalidation.

### Q22 — What production domain does the site use?

**Decision.** `micaelcf.tech` (owner-controlled DNS). The EN site is served at the apex, and pt-BR under `/pt`. The domain is verified in Resend for sending (e.g. `noreply@micaelcf.tech`). GitHub OAuth callback: `https://micaelcf.tech/api/auth/callback/github`. `ORIGIN=https://micaelcf.tech` in production.

**Why.**

1. Unblocks Resend domain verification (Q13).
2. Fixes the OAuth callback (Q5), canonical/`hreflang` URLs (Q6) and OG URLs (Q8).

**Evidence.** A: owner statement.
**Dissent.** none. Forced by Q5, Q6 and Q13 needing a stable origin.
**Riskiest assumption.** `.tech` DNS can carry Resend's SPF/DKIM/DMARC records alongside Vercel's records.
**Test.** Add the domain in Vercel and in Resend, then confirm both verify.
**Would reopen if.** Resend verification fails on the domain.

---

## 2. Corrections

- **Package manager.** `CLAUDE.md`/`AGENTS.md` state "npm"; `package.json` `devEngines.packageManager` pins **bun 1.4.5** and a `bun.lock` exists. (A)
- **Auth as scaffolded is open.** Public sign-up exists in demo routes; not safe to ship. (A)
- **`enhanced-img` does not cover backoffice uploads.** It only optimizes build-time imports. (B)
- **wuchale does not translate DB content.** It extracts strings from source code only. Per-locale DB fields are a separate mechanism (Q6). (B)
- **adapter-bun is the wrong adapter for the chosen host.** It's replaced by adapter-vercel (Q4). (A)
- **The demo `task` table is scaffold residue** (`src/lib/server/db/schema.ts:3`), not part of the product. Delete it with the demo routes. (A)

## 3. Decisions taken by the interviewer

- **Scale = `standard`.** Forced by persisted schema + auth + new dependencies (skill rule). (A)
- **Integration secrets stored encrypted.** I decided this because you deferred it ("take care of persisting integrations securely"). An `integration` table holds `baseUrl`, `model` and `apiKeyCiphertext`. The key is encrypted with **AES-256-GCM** (random 96-bit IV per write, auth tag stored) using a 32-byte master key from the `INTEGRATIONS_ENCRYPTION_KEY` env var, which never goes in the DB. The key is **write-only** in the UI: after saving, the backoffice shows only `••••last4` and a "replace" action, and the plaintext never reaches a load function or the client. It is decrypted server-side only at call time. A "test connection" action calls `GET {baseUrl}/models`. `baseUrl` must be `https:` (or `http://localhost` in dev) to limit SSRF from a stolen session. **Dissent:** storing the key only in an env var is simpler and keeps it out of the DB entirely, but you asked to configure it from the backoffice. **Would reopen if** a second secret-bearing integration needs key rotation (then version the master key with a `keyId` column). Evidence B: standard envelope pattern, not yet implemented. Say so if you disagree.

- **Resume staleness indicator.** I decided this to offset the drift risk Q11 accepts. The backoffice dashboard shows a "Resume PDF may be stale" warning per locale whenever any experience, skill or education item was published after that locale's PDF upload. It's cheap (one timestamp comparison) and only advisory, so it never blocks anything. Evidence B. Say so if you disagree.

- **Locale routing.** EN at `/`, pt-BR at `/pt/...`. No `Accept-Language` redirect, because a per-header redirect would split the ISR cache (Q4) and surprise crawlers. A first-visit, dismissible "Ver em português" hint appears client-side when `navigator.language` starts with `pt`. The switcher maps to the same item in the other locale (guaranteed to exist by Q7). Evidence B.
- **Resume content entities.** `education` and `certification` are entities of their own (institution/issuer, title, period, credential URL, per-locale text), both included in the publish gate. `skill` is grouped by category (e.g. Languages, Frameworks, Infra) with a manual order. **No proficiency bars or percentages**: they read as unprofessional to engineers and can't be verified. Evidence B.
- **OG images.** Generated per project per locale **on publish** (satori → resvg, design tokens) and stored as media (Q3). Static pages get one generated default per locale. That keeps image generation off visitors' requests. Evidence B (C on satori/resvg fitting inside a Vercel function on Hobby).
- **Accessibility floor.** WCAG 2.2 AA for both themes (contrast checked on tokens), full keyboard operability, visible focus rings, and every motion effect has a reduced-motion path (Q9/Q17). axe checks run in the Playwright e2e suite. Evidence B.
- **Backups.** A weekly scheduled GitHub Action runs `pg_dump` against Neon into an encrypted artifact (storage stays well under the 1 GB Free limit even with images). Neon Free's own restore window is short, and that's not a backup strategy. Evidence C: Neon Free restore-window length not verified this session.
- **SEO.** Per-locale sitemap with `hreflang` alternates, canonical URLs, JSON-LD `Person` on home and `CreativeWork` on case studies, `robots.txt` disallowing `/admin`. Evidence B.

## 4. Still open

### Q-D1 — Visual identity: palette, typography, hero form. CLOSED by P1 and P2

**Blocked on.** The owner seeing options. No existing screen or well-known pattern covers a gooey/metaball hero plus scoped ink cursor in a dark-first identity, so per the skill's prototype gate this is a design question, not one for the interviewer to decide.
**Cost of leaving it open.** The token set (colours, type scale, radii, motion curves) and the hero spec can't go into the PRD. Data model, backoffice, auth, hosting and i18n are unaffected.
**Provisional.** Dark neutral base, one saturated accent, a geometric sans for display with a highly legible sans for body. This is only a placeholder and must not appear in the PRD as a decision.

---

## Prototype decisions

> **Scope of the prototypes.** `prototypes/home.html` and `prototypes/hero.html` are **layout references**: structure, regions, information hierarchy and the shape of the hero → split transition. Their colours, spacing, animation curves, timings, amplitudes and implementation are illustrative. **The Q-decisions and the contract take precedence** (Q1 content-first, Q9 budget and reduced motion, Q10 theme, Q17 signature-moment rules, Q18 a11y floor). A prototype value enters the build only after it is checked against those decisions.

### P1 — Home layout and identity (prototype `prototypes/home.html`)

**Decision.** **Hero first, then the page becomes the Split index (variant C)**. An element from the hero (the owner's avatar or photo) docks into the sticky left column as you scroll past the hero. The left column holds the docked avatar, name, headline, a scrollspy section index, links and résumé. The right column scrolls About → Experience → Work → Toolkit → Contact. Stolen from the losers: **C's scrollspy** (active section highlighted in the index) and **D's "Now" strip** under the hero (current role · based in + live local time · résumé). Identity: **acid lime accent** and **grotesk sans throughout**. The prototype's hex values and font stack are starting points, not the spec. Final token values must pass the WCAG AA floor in both themes.

**Why.**

1. Owner's call after comparing all five variants in the prototype.
2. C gives orientation and document-like reading, which suits the Q1 recruiter. The hero in front restores the full-bleed moment that C alone gives up.
3. The docking avatar makes the hero → split transition one continuous motion instead of a hard cut, and it carries identity into the reading layout.

**Evidence.** A: owner's selection from the prototype. B: the reasoning about C's tradeoffs, stated in the prototype bar.
**Dissent.** A (conventional) was the recommended baseline. It needs no scroll-linked choreography and works identically on mobile.
**Riskiest assumption.** A scroll-linked dock transition stays smooth (no jank, CLS < 0.05) and degrades cleanly on mobile, where the split collapses.
**Test.** The hero prototype (`prototypes/hero.html`) runs the dock on a 4× CPU-throttled profile and at a 390 px width.
**Would reopen if.** The dock causes CLS ≥ 0.05 or INP > 200 ms in the Lighthouse gate.
**Supersedes.** Q8's "home as a scroll narrative" layout detail. The IA (sections, deep pages) is unchanged.

### P2 — Hero form (prototype `prototypes/hero.html`)

**Decision.** **H1 Goo portrait.** The owner's real photo sits inside a wobbling blob (animated `border-radius`), with SVG-goo satellite droplets around it that merge into its edge and chase the pointer. Beside it: the availability pill, the greeting **"Hi, I'm Micael."** and the headline with CTAs. Stolen from the losers: **H2's letter spring**, at a smaller amplitude than the prototype (letters of the name ease away from the pointer; `pointer: fine` only, off under reduced motion), and **H1's greeting** instead of the bare name. On scroll, the portrait **docks** into the split view's left column: the blob settles into a small circle (on narrow viewports it goes into the sticky top bar). Sizes, timing and curve follow the contract, not the prototype. The "Now" strip sits at the bottom of the hero.

**Why.**

1. Owner's call after comparing five hero forms, each with the dock running.
2. The object that docks is the identity object (face plus organic shape), so the hero → split transition reads as one gesture.
3. Works on touch (ambient wobble and satellites) and keeps the headline readable (Q1). Needs no WebGL, because the goo is an SVG filter over a bounded area (Q17 budget).

**Evidence.** A: the owner's selection, plus measurements from the prototype at 1366×860 on Edge. The dock lands within 0 px of its slot in all five variants, frame p95 is 16.7 ms at 4× CPU throttle while scrolling through the dock, CLS is 0.022, and there are no console errors. C: production SSR/ISR behaviour of the dock, because the prototype is client-rendered.
**Dissent.** H4 Ink reveal ties the hero most strongly to the ink cursor and to the "gooey ink" reference.
**Riskiest assumption.** Taking the SSR-rendered portrait out of the page flow and fixing it on hydration causes no layout shift, as long as the hero slot keeps its reserved size.
**Test.** Lighthouse CLS on the production home page, with the hero slot sized and the floating avatar added after hydration.
**Would reopen if.** CLS ≥ 0.05 is caused by the dock, or no usable photo exists (fallback: monogram blob).
**Supersedes.** Q17 #1 "gooey/metaball hero behind the name". It is now a goo portrait, and the hero needs no WebGL.

#### Information needs of the chosen screen (become requirements RF-050…RF-056)

| Region               | Shows                                                                                                                                                      | Source                                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Hero                 | availability (optional), greeting with name, headline, CTAs (work, contact), portrait                                                                      | `ProfileDoc.availability/name/headline/avatar` and UI copy (wuchale)                                                         |
| Now strip            | current role + company · location + live local time · availability · résumé PDF (EN·PT)                                                                    | experience with `period.end = null` (latest start) · `ProfileDoc.location` + **`ProfileDoc.timezone` (new)** · `resume_file` |
| Left column (docked) | portrait 72 px, name, location, headline, scrollspy index (About, Experience, Work, Toolkit, Contact), résumé, GitHub, LinkedIn, local time + availability | `ProfileDoc`, `resume_file`                                                                                                  |
| About                | bio                                                                                                                                                        | `ProfileDoc.bio`                                                                                                             |
| Experience           | period, title · company, summary, stack                                                                                                                    | `ExperienceDoc` list (ordered by `position`, then start desc)                                                                |
| Work                 | cover thumb, title, confidential chip, pitch, first metric                                                                                                 | featured `ProjectDoc`s (`featured = true`, by `position`)                                                                    |
| Toolkit              | skill groups with chips                                                                                                                                    | `SkillGroupDoc` list                                                                                                         |
| Contact              | email (copy), form                                                                                                                                         | `ProfileDoc.email`, Q12–Q14                                                                                                  |

#### Data assumptions (graded)

- **B: one call serves the whole home page.** `getHomeData()` already returns profile, experiences, featured projects, skills and the media index (`contract/signatures.md`). It must add the resume locales present and the timezone. _Invalidated if_ a region needs a second round trip.
- **B: "current role" is derivable.** It is the experience whose `period.end` is `null` with the latest `start`. _Invalidated if_ the owner holds two concurrent roles (then add an explicit `isCurrent` flag).
- **C: the photo works at both 72 px and ~360 px.** The 640 px AVIF/WebP variant covers both, using `object-fit: cover` on a square crop. _Invalidated if_ the uploaded photo is not roughly square or the face falls outside the centre crop (then add a focal point to `MediaRef`).
- **A: the dock is transform-only.** The prototype animates `transform`, `width`, `height` and `border-radius` on a fixed element. Production should animate `transform: translate() scale()` only, which avoids layout work.

## Amendments — Stage 3 discovery (2026-12-14)

The scouts checked these against the actual libraries. Each one corrects the decision it names. The decision itself stands unless the entry says "supersedes". Details are in `.ef/portfolio-v1/log.md` and `contract/*`.

- **Q3**: `/media` edge caching comes from **ISR on the endpoint**, not from `Cache-Control` alone, because Vercel's CDN needs `s-maxage` (A). postgres.js reads `bytea` hex-encoded, about 2× egress per DB read (B), so only `/media` ever selects the bytes. Drizzle needs a `customType` for `bytea`.
- **Q4**: adapter-vercel 7.0.5 supports Kit 3, and ISR revalidates on demand with the bypass token (A), so the riskiest assumption **holds**. Hobby functions get 300 s and 1 vCPU, not ~10 s. Pin `runtime: 'nodejs24.x'`. Each deploy starts with an empty ISR cache. Revalidation applies to the apex domain only.
- **Q5**: the allowlist uses better-auth `user.validateUserInfo` with `String(profile.id)`. `disableSignUp` is **not** used, because it would block the owner's first login.
- **Q6**: locale routing uses a real `[[lang=lang]]` route segment, not `reroute`. wuchale's `url` config is not used. Extraction runs before the build (R1).
- **Q9**: `LazyMotion` does not reduce bundle size in svelte-motion, so size control comes from named `Motion*` imports. `reducedMotion="user"` still animates opacity and colour, so the hero and cursor branch on `useReducedMotionConfig`. The LCP element never starts at `opacity: 0`. svelte-motion's dependencies are at 15.0.2, not ^12.40.
- **Q14**: the fill-time token comes from a remote `query`. A timestamp baked into ISR-cached HTML would be stale.
- **Q15**: **supersedes `:::callout`.** Callouts use `> [!NOTE]` syntax through an in-house plugin, because remark-directive mangles prose like `10:30`. The order is sanitize → Shiki. Footnotes need `clobberPrefix: ''`.
- **Q17**: **supersedes "View Transitions + `layoutId`".** The morph uses native View Transitions only, because `layoutId` across a SvelteKit navigation is undocumented.
- **Q19**: Bits UI has no Toast, so toasts use `svelte-sonner`. Add the required peer `@internationalized/date`.
- **Q20**: wuchale's client runtime has one global locale, so the preview shows one locale at a time with a toggle.
- **OG images (interviewer decision)**: satori → sharp. resvg is dropped.

## Amendments — Stage 4 build and Stage 5 audit (2026-12-14)

These came from building the feature and from audit round 1, which the owner closed without a verify round. Each entry corrects the decision it names. Details, commits and proofs are in `.ef/portfolio-v1/log.md`.

- **Q1 / P2**: the letter spring springs only the **name** (not the whole greeting) and loads after idle, with a fine pointer and no reduced motion. The greeting is "Hi, I'm {name}." from `ProfileDoc.name`, not a hard-coded "Micael".
- **Q6 / R1**: wuchale stays. @wuchale/svelte gives `.svelte.ts` files no runtime inside functions, so `wuchale.config.js` maps `.svelte.ts` to `.svelte.js` for both reactive deciders. SVG keywords like `SourceGraphic` must not be extracted.
- **Q9**: the budget is now **enforced in CI**: `.github/workflows/ci.yml` runs the gates, unit tests on Postgres 17, js-budget and Lighthouse on every push. The latest local run: first-load JS 159.4 KB gzip; `/` perf 98 with LCP 2.0 s; the case study perf 100. The local gate never had a real avatar, so re-measure after the first deploy.
- **Q11**: `/resume` links the résumé PDFs that exist, as well as the home Now strip.
- **Q14**: **supersedes "token from a remote `query`".** The token comes from a remote **`command`**: a cached query read could return a stale token. The form never submits before the token reaches the 3 s minimum, refreshes it hourly while open, and renders only after hydration; a `<noscript>` notice points to the email link. `sendContact` is `form('unchecked')`, validating inside the visitor's locale.
- **Q18**: analytics was wired but never injected. The root layout now calls `inject()` and `injectSpeedInsights()` (not the `/sveltekit` entries, which need the removed `$app/stores`). `/admin` traffic is dropped before sending.
- **Q20**: the live preview covers **every** content kind (profile → Hero + Now strip; experience; education, certification and skill sections), with an error boundary.
- **Q21**: revalidation must hit each page's `__data.json` twin as well, because adapter-vercel caches it as its own ISR entry. Experience changes also refresh `/projects`. Expected 404s (unpublish, old slug) are not failures. Publish refuses missing media references, and unpublishing or deleting an experience still linked by published projects is refused (`linked_projects`).
- **Testing (I2)**: Obscura has no `DataTransfer`, no sequential focus navigation, no `:focus-visible`, writes `disabled="false"` as an attribute, and does not hydrate the backoffice. Admin, upload, keyboard and axe e2e run on the installed Edge (`@chromium`).
- **Local safety (machine)**: shells here export another project's `DATABASE_URL`. The seed resets only `portfolio*` databases, and drizzle and e2e read this repo's `.env` first; an explicit `DIRECT_DATABASE_URL` wins for production migrations.

## Decision matrix

| Q    | Topic                                          | Stage 2 anchor                                      |
| ---- | ---------------------------------------------- | --------------------------------------------------- |
| Q1   | Audience & positioning                         | RFC §Context / PRD §Personas                        |
| Q2   | Content storage                                | RFC §Architecture-Storage                           |
| Q3   | Media pipeline                                 | RFC §Media / PRD §Backoffice-Media                  |
| Q4   | Hosting & caching                              | RFC §Deployment                                     |
| Q5   | Admin auth                                     | RFC §Security / PRD §Backoffice-Access              |
| Q6   | i18n (EN + pt-BR, wuchale)                     | RFC §i18n / PRD §Localization                       |
| Q7   | Publish gate + AI translate draft              | PRD §Backoffice-Publishing / RFC §Integrations      |
| Q8   | Public IA                                      | PRD §Public-Site-Map                                |
| Q9   | Perf budget + svelte-motion                    | RFC §Performance / PRD §NFR                         |
| Q10  | Theme default                                  | PRD §Theming                                        |
| Q11  | Resume PDF (uploaded)                          | PRD §Backoffice-Resume                              |
| Q12  | Contact links + form                           | PRD §Contact                                        |
| Q13  | Contact delivery (DB + Resend)                 | RFC §Integrations / PRD §Backoffice-Inbox           |
| Q14  | Contact anti-spam (no CAPTCHA)                 | RFC §Security / PRD §Contact                        |
| Q15  | Long-form format (Markdown)                    | RFC §Content-Rendering                              |
| Q16  | Project ↔ experience + confidential mode       | RFC §Data-Model / PRD §Projects                     |
| Q17  | Signature moments (hero, morph, scoped cursor) | PRD §Motion / RFC §Performance                      |
| Q18  | Analytics (Vercel)                             | RFC §Observability                                  |
| Q19  | Backoffice foundation (Bits UI)                | RFC §Frontend-Architecture                          |
| Q20  | In-browser live preview                        | RFC §Frontend-Architecture / PRD §Backoffice-Editor |
| Q21  | Working copy + published snapshot              | RFC §Data-Model / PRD §Backoffice-Publishing        |
| Q22  | Domain `micaelcf.tech`                         | RFC §Deployment                                     |
| Q-D1 | Visual identity (open → prototype)             | PRD §Design-System (after prototype)                |
| R1   | wuchale gated by spike (Stage 3)               | `.ef/portfolio-v1/contract/i18n.md`                 |

## Investigation trail

- Repo state: fresh `sv create` scaffold, no commits; SvelteKit 3.2, Svelte 5, Tailwind 4, Drizzle/Postgres, better-auth, adapter-bun, Vite+.
- Only table: demo `task` (`src/lib/server/db/schema.ts:3`).
- References read: feralui.dev (React physics toys), ferndesk.com (content-first marketing), reactbits blob cursor (React, "liquid metal" cursor). All motion references are React — every effect must be ported to Svelte.
- Neon Free limits fetched from neon.com FAQ (2026-12-07).
- svelte-motion API surface read from `motion.svelte.page/llms.txt` (`@humanspeak/svelte-motion`, MIT, depends on `motion`/`motion-dom` ^12.40).
- wuchale scope read from wuchale.dev: compile-time extraction from source only.
- Load-bearing compatibility assumptions with no test run yet. Each is a cheap pre-Stage-4 spike: wuchale × SvelteKit 3/Vite+ (Q6), svelte-motion bundle size (Q9), adapter-vercel ISR on SvelteKit 3 (Q4), Bits UI × SvelteKit 3 (Q19), isomorphic Markdown parity (Q20).
- Owner pushback was raised once on Q17 (three moments vs Q1's cap). Resolved by scoping the cursor, and Q1 was amended.

## Amendments — real content and visual layer (2026-12-15)

Owner decisions taken during the content pass. Each one overrides the decision it names.

- **P2 / motion (overrides "no WebGL")**: the cursor is the React Bits BlobCursor, ported with full prop parity (three.js, `ink` material, `--accent` colour). It runs site-wide on public pages and replaces the ink cursor. It is loaded after idle as its own chunk, only with a fine pointer, without reduced motion, and with the cursor preference on. The portrait frame is a living SVG blob (spring physics plus noise breathing) that reacts to the pointer.
- **Icons**: MingCute through unplugin-icons, compiled to Svelte components per icon, with no runtime and no network.
- **Content policy**:
  - Metrics: only confirmed outcomes. Engineering numbers are published only with their real context (load test, single-machine benchmark).
  - Employers: Starti, EdgeDNS and Vituax are named in experience entries; the case studies are confidential and anonymized.
  - Positioning: headline "product-minded full-stack engineer"; no job-search signal anywhere.
  - Vituax sits inside the Starti entry.
  - Titles follow Strider's domain titles.
  - Certifications: the 18 dated ones from LinkedIn, with credential links.
  - The IJSNET 2022 paper is mentioned in the education entry.
  - No résumé PDFs are seeded; they are uploaded from the backoffice.
- **Testimonials** (new content kind): the 3 LinkedIn recommendations, verbatim in the original language with a faithful translation, shown in a bento grid on the home page.
- **Content as code**: `content/` holds the real portfolio. `vpx scripts/seed.ts --target dev` loads it locally; `scripts/content-import.ts` loads it into an empty production database. Both go through the publish gate. e2e keeps its fixtures.
