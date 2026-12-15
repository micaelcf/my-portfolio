# S8 — public site: home (hero → split), projects, case study, résumé, SEO · ~30 files · new

Owns: `src/routes/[[lang=lang]]/+page.svelte`, `src/routes/[[lang=lang]]/+page.server.ts`, `src/routes/[[lang=lang]]/+layout.svelte`, `src/routes/[[lang=lang]]/+error.svelte`, `src/routes/+error.svelte`, `src/routes/[[lang=lang]]/projects/**`, `src/routes/[[lang=lang]]/resume/**`, `src/routes/sitemap.xml/**`, `src/routes/robots.txt/**`, `src/lib/components/public/**`, `src/routes/public.e2e.ts`, `src/routes/home.e2e.ts`
Except: `src/lib/components/public/ContactForm.svelte`, `src/lib/components/public/ContactForm.svelte.spec.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/signatures.md, contract/i18n.md, contract/motion.md, contract/content-rendering.md

Outcome: every public page renders published content in both locales, from one load each, using the design-system primitives (S4), `Prose` (S3), view models (S5) and `ContactForm` (S7). Layout reference: `docs/features/portfolio-v1/prototypes/hero.html` H1 — structure only; look and motion per contract.
Public components take view models only (Q20 seam) so S9's preview can render them. e2e runs against `vpx scripts/seed.ts --target e2e`.
Request any change to `[[lang=lang]]/+layout.server.ts` in your report (lead-owned).

**C82** · RF-001, RF-005 — `/` renders an `<h1>` with `aria-label="Hi, I'm Micael."`, the seeded headline, CTAs linking to `#work` and `#contact`; `/pt` renders the pt-BR greeting and headline
Proof: `bunx playwright test src/routes/home.e2e.ts -g "hero"`

**C83** · RF-005 — the hero portrait `<img>` has explicit `width`/`height`, `fetchpriority="high"`, and computed `opacity` 1 at `load`
Proof: `bunx playwright test src/routes/home.e2e.ts -g "portrait lcp"`

**C84** · RF-052 — after the hero, the right column contains `#about`, `#experience`, `#work`, `#toolkit`, `#contact` in that order; the left column contains the name, location, headline, a résumé link, GitHub and LinkedIn links
Proof: `bunx playwright test src/routes/home.e2e.ts -g "split"`

**C85** · RF-053 — scrolling `#work` into view sets `aria-current="true"` on the Work index link and on no other
Proof: `bunx playwright test src/routes/home.e2e.ts -g "scrollspy"`

**C86** · RF-050 — after scrolling 1.5 viewport heights, the portrait's bounding box matches the dock slot's within 1 px at 1366×860 and at 390×844 (top bar)
Proof: `bunx playwright test src/routes/home.e2e.ts -g "dock lands"`

**C87** · RF-050 — with `reducedMotion: 'reduce'`, at a scroll of 30 % of the hero height the portrait box equals either the hero slot or the dock slot box (never in between)
Proof: `bunx playwright test src/routes/home.e2e.ts -g "dock reduced"`

**C88** · RF-051 — the Now strip shows the seeded current role and company, the location, a `HH:MM` time for the profile timezone, and résumé links to `/resume.pdf` and `/pt/resume.pdf`
Proof: `bunx playwright test src/routes/home.e2e.ts -g "now strip"`

**C89** · RF-011 — clicking the copy-email control writes the seeded email to the clipboard and shows a "Copied" state
Proof: `bunx playwright test src/routes/home.e2e.ts -g "copy email" --project edge`

**C90** · RF-002 — `/projects` lists the 2 published projects and not the draft-only one; `/projects/<slug>` renders the title and Markdown body; `/projects/nope` → 404 with the localized error page; a URL that matches no route (`/no-such-page`, `/pt/no-such-page`) → 404 with the same page, in the URL's locale, with a link home in that locale
Proof: `bunx playwright test src/routes/public.e2e.ts -g "projects"` and `bunx playwright test src/routes/i18n.e2e.ts -g "unmatched url"`

**C91** · RF-002 — `/resume` shows experiences, education, the certification and skill groups
Proof: `bunx playwright test src/routes/public.e2e.ts -g "resume"`

**C92** · RF-003 — on `/projects/<slug>` the switcher links to `/pt/projects/<slug>`; `<head>` has `hreflang` `en`, `pt-BR`, `x-default` alternates and a canonical, all absolute on `ORIGIN`
Proof: `bunx playwright test src/routes/public.e2e.ts -g "locale links"`

**C93** · RF-003 — with `navigator.language = 'pt-BR'`, `/` shows the dismissible pt hint; after dismissing and reloading it is absent; `/pt` never shows it
Proof: `bunx playwright test src/routes/public.e2e.ts -g "pt hint"`

**C94** · RF-006 — clicking a project card calls `document.startViewTransition` once and the case-study title carries `view-transition-name: cs-title`; with reduced motion it is not called
Proof: `bunx playwright test src/routes/public.e2e.ts -g "morph" --project edge`

**C95** · RF-017 — `/sitemap.xml` lists every public path in both locales with `xhtml:link` alternates; `/robots.txt` disallows `/admin`; home has JSON-LD `@type: Person`; a project page has `og:image` = `/media/<hash>.png` of that locale
Proof: `bunx playwright test src/routes/public.e2e.ts -g "seo"`

**C96** · RF-008 — no element inside the hero or the first viewport has computed `opacity: 0` at `load` with JS disabled
Proof: `bunx playwright test src/routes/home.e2e.ts -g "no hidden content"`
