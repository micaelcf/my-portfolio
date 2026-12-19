# Content rendering (Markdown, Q15 / Q20)

Source: ContentMedia scout report (npm and upstream source, A unless marked). **Nothing has been run.** The parity test is the proof.

## Packages

`unified@11` · `remark-parse@11` · `remark-gfm@4` · `remark-rehype@11` · `rehype-sanitize@6` · `rehype-external-links@3` · `rehype-stringify@10` · `shiki@4` + `@shikijs/rehype@4` + `@shikijs/langs` + `@shikijs/themes`. All are ESM and browser-safe (the vfile `#minpath` browser map).

## Callouts: GFM alert syntax, not directives

Write `> [!NOTE]`, `> [!TIP]` or `> [!WARNING]` as the first line of a blockquote. These are handled by an **in-house `remarkCallout`** (`#lib/content/remark-callout.ts`, ~30 lines). It turns the blockquote into `<aside class="callout callout-<type>">` with a `<p class="callout-title">` whose text is a **localized** label passed in per locale.

- **`remark-directive` is rejected.** It turns ordinary prose such as `10:30` and `16:9` into text directives (`micromark-extension-directive` `directive-text.js:24-30`), which silently drops text and emits an empty `<div>` inside a `<p>`. This supersedes Q15's `:::callout`.
- **`remark-github-blockquote-alert@2.1.1` is rejected.** Its title text is hard-coded in English and it emits inline `<svg>` octicons, which the default sanitize schema strips (both read in its `lib/index.js`).

## Pipeline: one frozen processor, sync, identical in both runtimes

```ts
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import rehypeShikiFromHighlighter from '@shikijs/rehype/core';
// static imports only, never lazy: typescript, javascript, svelte, tsx, json, bash, sql, go, python, rust, yaml, css, html, diff, dockerfile
const highlighter = createHighlighterCoreSync({
	themes: [cssVarsTheme],                       // createCssVariablesTheme({ name: 'tokens', variablePrefix: '--shiki-' })
	langs: [/* static lang objects */],
	engine: createJavaScriptRegexEngine({ target: 'ES2024' }) // pinned. 'auto' differs between Node and Chromium
});
const processors: Record<Locale, Processor> = /* built once per locale, then .freeze() */;
unified()
	.use(remarkParse).use(remarkGfm).use(remarkCallout, { labels: t.callouts })
	.use(remarkRehype, { footnoteLabel: t.footnotes, footnoteBackLabel: t.back })  // per-locale labels
	.use(rehypeSanitize, schema)                   // untrusted → safe
	.use(rehypeShikiFromHighlighter, highlighter, { theme: 'tokens', fallbackLanguage: 'text', addLanguageClass: true })
	.use(rehypeExternalLinks)                      // trusted post-processing: rel="noopener noreferrer" target=_blank on http(s) hosts ≠ ORIGIN
	.use(rehypeStringify)
	.freeze();
export function renderMarkdown(md, locale) { return String(processors[locale].processSync(md)); }
```

- `t` (callout titles, footnote labels) is a static `Record<Locale, …>` map inside `markdown.ts`. Plain `.ts` files are outside wuchale's extraction globs, and these labels belong to the renderer.
- **Order is sanitize → Shiki.** This is the rehype-sanitize README's own guidance. The default schema already keeps `code.className = /^language-./`, and node `data` (fence meta) survives sanitize (`hast-util-sanitize/lib/index.js:731`). Shiki runs on trusted, already-sanitized input, so **no `style` allowance** is added to the schema.
- `allowDangerousHtml` stays false, so raw HTML in Markdown is dropped.
- Never use Oniguruma/WASM, `forgiving: true` or `createJavaScriptRawEngine`.

## Sanitize schema

```ts
const schema = {
	...defaultSchema,
	clobberPrefix: '', // remark-rehype already prefixes footnote ids. Double prefix breaks links (remark-gfm#28)
	tagNames: [...(defaultSchema.tagNames ?? []), 'aside'],
	attributes: {
		...defaultSchema.attributes,
		aside: [['className', 'callout', /^callout-(note|tip|warning)$/]],
		p: [...(defaultSchema.attributes?.p ?? []), ['className', 'callout-title']],
		img: [...(defaultSchema.attributes?.img ?? []), 'loading', 'decoding']
	},
	protocols: { ...defaultSchema.protocols, src: ['https'] } // /media/... relative URLs remain allowed
};
```

Because `clobberPrefix: ''` is set, user-provided `id`/`name` attributes are only reachable through footnotes, which have no attribute syntax. Accepted.

## Images in Markdown

`![alt](/media/<hash>.<ext>)` comes from the media picker, which inserts the 1280 px WebP. Post-sanitize, a trusted rehype step adds `loading="lazy" decoding="async"` and wraps the image in `<picture>` with AVIF/WebP sources when the hash is in the media index (server only; the preview uses the plain `<img>`, an accepted divergence).

After sanitizing, an image that is not inside a link is wrapped in `<button type="button" data-zoom aria-haspopup="dialog">`: on a case study it opens the image viewer (zoom, pan, every case-study image in order). **Amended 2026-12-18 (owner request).**

## Rendering

- `#lib/components/Prose.svelte` is the only `{@html}` (lint disable comment), styled with design tokens. Code token colours come from `--shiki-*` variables per theme.
- Server: `toProjectPageVM` calls `renderMarkdown` during the ISR render.
- Editor: dynamic `import('#lib/content/markdown.ts')`, so Shiki never enters public bundles. Re-render on input with a ~150 ms debounce.

## Parity test (Q20)

- Fixture `src/lib/content/__fixtures__/case-study.md` covers GFM tables, task lists, footnotes, all alert types, code in ≥ 4 languages, `10:30`, `16:9`, a raw `<script>`, a `javascript:` link and a `/media/` image.
- Expected output `case-study.html` is committed.
- `markdown.spec.ts` (node) and `markdown.svelte.spec.ts` (Chromium) both assert `renderMarkdown(fixture, 'en') === expected`.
