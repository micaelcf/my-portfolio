# Motion and theming (Q9, Q10, Q17)

Source: UiMotionLibs scout report (npm, motion.svelte.page docs, Kit 3 local source).

## Libraries

- `@humanspeak/svelte-motion@15` (peer `svelte ^5`, it pulls in `motion@15.0.2` and `motion-dom`). It is developed against Kit 2, so S-spike confirms it works on Kit 3.
- `bits-ui@2` + **`@internationalized/date`** (a required peer) for the backoffice. **Toasts use `svelte-sonner@1`**, because Bits UI has no Toast.

## Bundle discipline

- **Use named imports only**: `import { MotionDiv, MotionSpan, AnimatePresence } from '@humanspeak/svelte-motion'`. `motion.<tag>` is banned because it pulls in 170+ wrappers.
- **`LazyMotion` does not reduce bundle size** in this library (`docs/lazy-motion.md`), so don't use it for size.
- `svelteMotionOptimize` (Vite plugin) only goes in if the S-spike build shows named imports don't tree-shake under Rolldown.
- Heavy effects are separate dynamic chunks loaded after `requestIdleCallback`: the living-blob physics, the letter spring, the dock controller and the cursor. **Amended 2026-12-15 (owner request):** the cursor is the React Bits BlobCursor ported with full prop parity, which needs `three` (WebGL). It is the only `three` user and lives in its own after-idle chunk (`SiteBlobCursor`, about 151 KB gzip), so it never counts toward first-load JS. The chunk is fetched only when the cursor can show (fine pointer, no reduced motion, preference on); a visitor who turns it on later (header toggle) or whose media changes gets it then. The portrait blob stays SVG.

## Reduced motion

- Wrap the app in `<MotionConfig reducedMotion="user">`. In this library that **still animates opacity and colour** (`docs/motion-config.md`), and only skips transforms and layout.
- The hero, the cursor and every looping or ambient animation branch on `useReducedMotionConfig().current`. When it is true: the hero shows a static frame, the cursor never mounts, and no loops run.
- CSS animations sit behind `@media (prefers-reduced-motion: no-preference)`.

## LCP and SSR

- svelte-motion renders `initial` on the server and starts the entrance animation with an inline WAAPI bootstrap before hydration (`docs/optimized-appear.md`).
- **The LCP element (the hero name or headline) must never start at `opacity: 0`.** Use `initial={false}` or a transform-only entrance (`y: 8 → 0`, no opacity change).
- Below-the-fold reveals use `whileInView` with `initial={{ opacity: 0, y: 12 }}`. When JS is unavailable they stay hidden, which is accepted for decorative reveals only, never for content needed to understand the page. Section text content is never gated behind a reveal.

## Page morph (Q17 #2): native View Transitions only

- **No `layoutId` across routes.** It is not documented to survive a SvelteKit navigation (`docs/layout-animations.md`, `animate-presence.md`).
- In the root `+layout.svelte`:

```ts
onNavigate((nav) => {
	if (!document.startViewTransition || prefersReducedMotion()) return;
	return new Promise((resolve) => {
		document.startViewTransition(async () => {
			resolve();
			await nav.complete;
		});
	});
});
```

- **Names are assigned at click time, never statically on cards.** The clicked card gets `view-transition-name: cs-cover` / `cs-title` set on its cover and title just before navigating. The case-study header carries the same two names statically. A project rendered twice on one page would otherwise produce duplicate names and abort the transition (seen in the prototype: `Unexpected duplicate view-transition-name`).
- The gooey edge lives in CSS on `::view-transition-old/new(project-*)` (scale + border-radius + blur). SVG filters on view-transition pseudo-elements are unverified (C), so the fallback is a plain morph.
- Firefox without View Transitions gets an instant swap. That is acceptable.

## Home layout (P1, P2; layout reference only: `docs/features/portfolio-v1/prototypes/hero.html` H1)

The prototype fixes structure and hierarchy. Visual treatment and motion follow this contract and the Q-decisions, not the prototype.

- **Hero** (100vh): goo portrait on the right, with the availability pill, the greeting "Hi, I'm {name}." (wuchale copy), the headline and CTAs on the left. The **Now strip** forms its bottom edge (current role, location + local time, availability, résumé). It wraps on narrow viewports.
- **Split** after the hero: sticky left column (`position: sticky; top: 0; height: 100vh`) and a scrolling right column with sections `#about`, `#experience`, `#work`, `#toolkit`, `#contact`. On narrow viewports the left column collapses into a sticky top bar (small avatar, name, location). The breakpoint and sizes are set during the build.
- **Scrollspy**: an IntersectionObserver marks the index link of the section in view (`aria-current="true"`). The indicator style is set during the build.

## Signature moments (Q17 as amended by P2)

| Moment                                                                                                                                                                                                               | Chunk                         | Mounts when                                               | Never when                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Living blob portrait (`LivingBlob` + `living-blob.ts`): an SVG clip path from 14 spring-driven radial points with slow noise breathing; it bulges toward a near pointer, jiggles on fast moves and squashes on press | dynamic, after idle           | home hero visible                                         | reduced motion (static blob, no rAF)                                                             |
| Letter spring on the name (subtle; it must never impair reading the name)                                                                                                                                            | dynamic, after idle           | `(pointer: fine)`                                         | touch, reduced motion, while the dock is mid-transition                                          |
| Portrait dock (hero → split)                                                                                                                                                                                         | dynamic, after idle           | home page                                                 | reduced motion → no interpolation: portrait shown in the hero and in the dock without travelling |
| Card → case-study morph                                                                                                                                                                                              | none (CSS + View Transitions) | navigation between them                                   | reduced motion, unsupported browser                                                              |
| Blob cursor (`SiteBlobCursor` → `BlobCursor`, material `ink`, colour `--accent`)                                                                                                                                     | dynamic, after idle           | `(pointer: fine)` and not `localStorage.cursor === 'off'` | touch, reduced motion, cursor off, `/admin/**` (the chunk is not even fetched)                   |

- The blob cursor renders in one fixed, full-viewport, `pointer-events: none` WebGL layer; its rAF loop sleeps when the blob is calm and the pointer is away.
- Letter spring accessibility: the `<h1>` carries `aria-label` with the full greeting, and the per-letter spans are `aria-hidden="true"`. Letters are server-rendered fully visible (no hidden `initial`, per the LCP rule above).
- The blob cursor follows the pointer site-wide on public pages and trails the native cursor, which stays visible everywhere (`hideCursor={false}`): links and buttons keep their pointer and form fields their caret. The layer stays mounted over every element. **Amended 2026-12-18 (owner request):** the pointer sits on the head's top-left rim (`hotspot="top-left"`): the head rests down-right of it, like an arrow cursor's body, and its lead scales with its live radius, so the rim stays on the pointer as it swells, presses and regrows, and the spot about to be clicked stays uncovered. `cursorHead` publishes the head's centre. Over interactive elements (`INTERACTIVE` in `blob-cursor.ts`) the head swells to 1.3×; a press splashes droplets. Its goo bridges to the nearest `data-goo` target in reach (primary buttons, chips, cards, the portrait blob, the home section nav pills, contact link pills (`PillLink`), the back-to-top button; `goo-targets.ts`), and the target is carved out of the liquid so it flows behind it. "Under the pointer" is judged at the pointer, reach from the head's centre. With the pointer on a card (`ring`), the card's own solid targets in reach (its chips) win over its border and over targets off the card. Only on-screen targets are measured (an IntersectionObserver keeps the set), so pages with hundreds of chips stay cheap. While it shows, `<html>` carries `data-blob-cursor` for hover styles designed around the liquid.
- **Every `Chip` behaves like the home toolkit chips** (no opt-in prop): it is a goo target whose border turns accent as the goo attaches and that floods with accent under the pointer; without the blob cursor it lifts on a spring with an accent sweep; under reduced motion only its colours change. Inside a link (a project card) it keeps the link's pointer.
- Pause `requestAnimationFrame` on `visibilitychange` (hidden) and when the hero leaves the viewport (IntersectionObserver).

## Dock (P2): constraints, not choreography

Binding constraints (these come from Q9, Q17 and the a11y floor, not from the prototype):

- The hero and dock slots both reserve their size, and the portrait is server-rendered positioned over the hero slot. Docking must never shift layout (it counts toward the CLS < 0.05 budget).
- Scroll-linked, passive listeners, rAF-throttled. Animate compositor-only properties (`transform`, `opacity`). The living blob settles to a calm circle when docked.
- **No re-parenting of Svelte-owned nodes.** The hero and dock slots are empty, fixed-size placeholders. The travelling portrait is rendered once by the component, and a controller positions it with `transform` computed from the two slot rects. Without JS, the portrait renders statically over the hero slot through CSS.
- Hero portrait: a processed media-library asset (`MediaResolver` srcset, AVIF/WebP) with an explicit intrinsic size and aspect ratio. It is the likely LCP element, so it loads eagerly with `fetchpriority="high"`. The same asset is used for the blob and for the docked circle.
- It lands exactly on the dock slot at every viewport width, including the collapsed mobile top bar. The portrait and every name letter land exactly whatever moved the hero name since the page loaded (e.g. a client-side locale switch re-wrapping the greeting): the letters' homes are read live every frame. **Amended 2026-12-18 (owner request).**
- The flight never covers the Now strip: the strip is opaque and stacked above the travelling portrait and letters, so they pass behind it (status and metrics stay readable) on the way to the dock slot below it. **Amended 2026-12-18 (owner request).**
- Under reduced motion there is no interpolation: the portrait appears in the dock without travelling.
- Case-study image viewer (`Lightbox.svelte`, a lazy chunk): it grows out of the clicked image and zooms and pans with a glide; under reduced motion both are instant. It closes at once (no exit animation). **Amended 2026-12-18 (owner request).**
- It must pass the Q9 Lighthouse gate with every signature moment enabled.

Left to the builder: curve, scroll distance, timings, and when the left column's text fades in.
The prototype showed this is feasible (Edge, 4× CPU: frame p95 16.7 ms, CLS 0.022). That is evidence of feasibility, not a target.

## Theme (Q10)

- `src/app.html`: `<html lang="%lang%" data-theme="dark">`. A tiny inline script in `<head>` before `%sveltekit.head%`: `try{if(localStorage.theme==='light')document.documentElement.dataset.theme='light'}catch{}`. With a future CSP, add `nonce="%sveltekit.nonce%"`.
- Tailwind 4: `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));`. Tokens are CSS custom properties defined per `[data-theme]` in `src/routes/layout.css`, exposed to Tailwind through `@theme inline`.
- **Starting token values** (lime accent and grotesk are the P1 decisions; these hex values are provisional, taken from the prototype, and get adjusted wherever the WCAG AA check or design review requires):

| Token           | dark      | light     |
| --------------- | --------- | --------- |
| `--bg`          | `#08090a` | `#fafaf7` |
| `--surface`     | `#101112` | `#ffffff` |
| `--surface-2`   | `#17181a` | `#f2f2ee` |
| `--fg`          | `#f7f7f5` | `#0b0b0b` |
| `--muted`       | `#a3a3a3` | `#525252` |
| `--faint`       | `#6b6b6b` | `#737373` |
| `--border`      | `#262626` | `#e5e5e0` |
| `--accent`      | `#bef264` | `#4d7c0f` |
| `--accent-2`    | `#34d399` | `#047857` |
| `--on-accent`   | `#0a1200` | `#ffffff` |
| `--goo-opacity` | `.5`      | `.3`      |

- Every text/background pair is checked against WCAG AA in the a11y slice. `--faint` is used only for non-essential labels, and is checked at ≥ 4.5:1 for small text or else promoted to `--muted`.
- **Fonts**: a grotesk sans (P1). Proposed: **Geist** plus **Geist Mono**, self-hosted WOFF2 with latin + latin-ext subsets for pt-BR, `font-display: swap`, SIL OFL licence. This is vetoable, and weights and tracking are set during the build.
- The toggle writes `localStorage.theme` and `data-theme`, then fires the `theme_toggle` event.

## Performance gate (Q9)

- The local Lighthouse gate (`scripts/lighthouse.mjs`; not in CI) runs on `/` and `/projects/<fixture-slug>`, mobile profile, **with every signature moment enabled**. Thresholds: Performance ≥ 90, LCP < 2.5 s, CLS < 0.05, TBT as the INP proxy < 200 ms.
- First-load JS for `/` is ≤ 200 KB gzip, measured from the build manifest (sum of the entry chunk plus its static imports).
