# S4 — tokens, fonts, UI primitives, motion primitives · ~20 files · new

Owns: `src/routes/layout.css`, `static/fonts/**`, `src/lib/components/ui/**`, `src/lib/motion/**`, `src/lib/analytics.ts`, `src/lib/analytics.spec.ts`, `src/lib/tokens.spec.ts`
Except: `src/lib/motion/smoke.svelte.spec.ts`, `src/lib/motion/__smoke__/**`
Reads: contract/bindings.md, contract/naming.md, contract/motion.md

Outcome: the design language exists as reusable pieces the public site and backoffice compose: tokens for both themes, Geist fonts, buttons/pill/chip/input primitives, ThemeToggle, and motion primitives — `Goo` (bounded SVG goo field), `GooPortrait` (wobble + satellites), `LetterSpring`, `InkCursor`, `Reveal`, `Magnetic`, `prefersReducedMotion()`/`pointerFine()` helpers. No page composition (that is S8/S9).
Prototypes are layout references only; values follow `contract/motion.md`.

**C40** · RF-018 — in both themes, contrast ratio ≥ 4.5 for `--fg`/`--bg`, `--muted`/`--bg`, `--muted`/`--surface`, `--on-accent`/`--accent`, and ≥ 3 for `--accent`/`--bg` (large text/UI), computed from the values in `layout.css`
Proof: `vp test src/lib/tokens.spec.ts`

**C41** · RF-004 — clicking `ThemeToggle` flips `document.documentElement.dataset.theme` dark↔light, writes `localStorage.theme`, and calls `track('theme_toggle')`
Proof: `vp test src/lib/components/ui/ThemeToggle.svelte.spec.ts`

**C42** · RF-008 — with `prefers-reduced-motion: reduce` emulated, `Goo` and `GooPortrait` schedule no `requestAnimationFrame` after mount and `GooPortrait` has `border-radius: 50%`
Proof: `vp test src/lib/motion/Goo.svelte.spec.ts -t "reduced motion"`

**C43** · RF-007 — `InkCursor` does not render its layer when any of: `(pointer: coarse)`, reduced motion, `localStorage.cursor === 'off'`, pathname under `/admin`; it renders when none hold
Proof: `vp test src/lib/motion/InkCursor.svelte.spec.ts`

**C44** · RF-007 — over `[data-cursor-zone]` text the layer is visible, over an `<a>` inside the zone it is hidden; `document.body` computed `cursor` is never `none`
Proof: `vp test src/lib/motion/InkCursor.svelte.spec.ts -t "zones"`

**C45** · RF-054 — `LetterSpring` renders the text with `aria-label` on its wrapper and `aria-hidden="true"` on each letter span; letters have no inline `opacity`; under `(pointer: coarse)` pointer moves apply no transform
Proof: `vp test src/lib/motion/LetterSpring.svelte.spec.ts`

**C46** · RF-019 — `track(name, props?)` forwards to `@vercel/analytics` `track` only for the four names in `contract/naming.md`; unknown names are rejected at type level and ignored at runtime
Proof: `vp test src/lib/analytics.spec.ts`
