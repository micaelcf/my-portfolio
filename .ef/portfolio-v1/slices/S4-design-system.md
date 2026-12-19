# S4 — tokens, fonts, UI primitives, motion primitives · ~20 files · new

Owns: `src/routes/layout.css`, `static/fonts/**`, `src/lib/components/ui/**`, `src/lib/motion/**`, `src/lib/analytics.ts`, `src/lib/analytics.spec.ts`, `src/lib/tokens.spec.ts`
Except: `src/lib/motion/smoke.svelte.spec.ts`, `src/lib/motion/__smoke__/**`
Reads: contract/bindings.md, contract/naming.md, contract/motion.md

Outcome: the design language exists as reusable pieces the public site and backoffice compose: tokens for both themes, Geist fonts, buttons/pill/chip/input primitives, ThemeToggle, and motion primitives — `LivingBlob` (SVG living blob frame; physics in `living-blob.ts`, loaded after idle), `LetterSpring`, `BlobCursor` (the React Bits blob cursor, three.js) wrapped site-wide by `SiteBlobCursor`, `goo-targets.ts` (the `data-goo` targets the cursor's goo reaches for), `cursor.ts` (the `localStorage.cursor` preference), the `reveal`/`magnetic` actions, and `preferences.ts` (`reducedMotionQuery`/`finePointerQuery`, `prefersReducedMotion()`/`pointerFine()`). No page composition (that is S8/S9).
Prototypes are layout references only; values follow `contract/motion.md`.
**Amended 2026-12-15:** the scoped `InkCursor` became the site-wide React Bits `BlobCursor` (`contract/motion.md`, owner request) and `Goo`/`GooPortrait` became `LivingBlob`; C42–C44 state the shipped behaviour.

**C40** · RF-018 — in both themes, contrast ratio ≥ 4.5 for `--fg`/`--bg`, `--muted`/`--bg`, `--muted`/`--surface`, `--on-accent`/`--accent`, and ≥ 3 for `--accent`/`--bg` (large text/UI), computed from the values in `layout.css`
Proof: `vp test src/lib/tokens.spec.ts`

**C41** · RF-004 — clicking `ThemeToggle` flips `document.documentElement.dataset.theme` dark↔light, writes `localStorage.theme`, and calls `track('theme_toggle')`
Proof: `vp test src/lib/components/ui/ThemeToggle.svelte.spec.ts`

**C42** · RF-008 — with `prefers-reduced-motion: reduce` emulated, the `LivingBlob` portrait (rendered through `Portrait`) schedules no `requestAnimationFrame` after mount (past the idle timeout, under pointer moves) and keeps the server-rendered static blob; while `settled` it is the calm circle (`CALM_PATH`)
Proof: `vp test --run src/lib/components/public/Portrait.svelte.spec.ts -t "reduced motion"`

**C43** · RF-007 — `SiteBlobCursor` does not render its layer when any of: `(pointer: coarse)`, reduced motion (also when it turns on after mount), `localStorage.cursor === 'off'` (also when switched off later, in this or another tab), pathname `/admin` or under `/admin/`; it renders when none hold, including public paths that merely start with "admin"
Proof: `vp test --run src/lib/motion/SiteBlobCursor.svelte.spec.ts -t "SiteBlobCursor mounting"`

**C44** · RF-007 — the cursor layer stays mounted over any content and never hides the native cursor (`<html>` gets no inline `cursor`; `document.body` and form fields never compute `cursor: none`, links keep `pointer`); the head rests down-right of the pointer with the pointer on its top-left rim (published centre = pointer + `r × HOTSPOT_LEAD` on both axes); over an interactive element (`INTERACTIVE` in `blob-cursor.ts`) the head swells to 1.3× its resting size; its goo bridges to the nearest `data-goo` target in reach (smallest solid target under the pointer first, judged at the pointer; reach from the head's centre; card borders only from inside near the border, and a card's own chips in reach before its border). The shader then carves each target out of the liquid so it flows behind it; that pixel output is reviewed on screen, not asserted by these specs
Proof: `vp test --run src/lib/motion/SiteBlobCursor.targets.svelte.spec.ts` · `vp test --run src/lib/motion/SiteBlobCursor.svelte.spec.ts -t "keeps the native cursor visible"` · `vp test --run src/lib/motion/SiteBlobCursor.svelte.spec.ts -t "resting down-right of the pointer"` · `vp test --run src/lib/motion/goo-targets.spec.ts`

**C45** · RF-054 — `LetterSpring` renders the text with `aria-label` on its wrapper and `aria-hidden="true"` on each letter span; letters have no inline `opacity`; under `(pointer: coarse)` pointer moves apply no transform
Proof: `vp test src/lib/motion/LetterSpring.svelte.spec.ts`

**C46** · RF-019 — `track(name, props?)` forwards to `@vercel/analytics` `track` only for the four names in `contract/naming.md`; unknown names are rejected at type level and ignored at runtime
Proof: `vp test src/lib/analytics.spec.ts`
