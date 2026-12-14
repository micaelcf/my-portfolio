# S3 — Markdown rendering pipeline · ~8 files · new

Owns: `src/lib/content/markdown.ts`, `src/lib/content/remark-callout.ts`, `src/lib/content/markdown.spec.ts`, `src/lib/content/markdown.svelte.spec.ts`, `src/lib/content/__fixtures__/**`, `src/lib/components/Prose.svelte`
Except: `src/lib/content/__fixtures__/docs.ts`
Reads: contract/bindings.md, contract/content-rendering.md, contract/signatures.md

Outcome: one isomorphic `renderMarkdown(md, locale)` produces identical, sanitized, highlighted HTML on the server and in the browser.

**C31** · RF-027 — raw `<script>alert(1)</script>` and `<img onerror=…>` in Markdown produce no `<script>` and no `on*` attribute in output
Proof: `vp test src/lib/content/markdown.spec.ts -t "strips raw html"`

**C32** · RF-027 — `[x](javascript:alert(1))` renders without an `href` containing `javascript:`
Proof: `vp test src/lib/content/markdown.spec.ts -t "unsafe protocol"`

**C33** · RF-027 — a GFM footnote's reference `href` equals `#` + the footnote definition's `id` (no double `user-content-` prefix)
Proof: `vp test src/lib/content/markdown.spec.ts -t "footnote links"`

**C34** · RF-027 — `Meet at 10:30 in 16:9.` renders as `<p>Meet at 10:30 in 16:9.</p>` (no directive mangling)
Proof: `vp test src/lib/content/markdown.spec.ts -t "colon prose"`

**C35** · RF-027 — `> [!NOTE]\n> body` renders `<aside class="callout callout-note">` whose title is `Note` for `en` and `Nota` for `pt-BR`; `TIP` and `WARNING` map to `callout-tip`/`callout-warning`; an unknown `[!FOO]` stays a plain blockquote
Proof: `vp test src/lib/content/markdown.spec.ts -t "callouts"`

**C36** · RF-027 — a ```` ```ts ```` fence renders `<pre class="shiki …">` with token `<span>`s whose `style` uses `--shiki-` variables; an unknown language renders as plain text without throwing
Proof: `vp test src/lib/content/markdown.spec.ts -t "highlighting"`

**C37** · RF-027 — an `https://example.com` link gets `rel="noopener noreferrer"` and `target="_blank"`; a `/projects/x` link gets neither
Proof: `vp test src/lib/content/markdown.spec.ts -t "external links"`

**C38** · RF-026 — `renderMarkdown(fixture, 'en')` equals the committed `__fixtures__/case-study.html` in node
Proof: `vp test src/lib/content/markdown.spec.ts -t "parity"`

**C39** · RF-026 — the same call equals the same committed file in Chromium
Proof: `vp test src/lib/content/markdown.svelte.spec.ts -t "parity"`
