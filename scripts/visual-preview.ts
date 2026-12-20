/**
 * Renders a case-study body to one standalone HTML page, both themes side by side, so its visuals
 * can be checked in a browser without a database or a dev server. Lists every ```diagram or
 * ```chart block that failed to render (it stays a code block) and exits 1 if there is one.
 *
 *   vpx scripts/visual-preview.ts content/projects/clinipay.en.md
 *   → .data/visual-preview/clinipay.en.html  (open it with file://)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderMarkdown } from '#lib/content/markdown.ts';

const file = process.argv[2];
if (!file) {
	console.error('Usage: vpx scripts/visual-preview.ts <content/projects/slug.locale.md>');
	process.exit(1);
}

const markdown = readFileSync(file, 'utf8');
const locale = file.includes('.pt-BR.') ? 'pt-BR' : 'en';
const html = renderMarkdown(markdown, locale);

// Each visual block on its own: one that renders becomes a figure, one that doesn't stays code.
const blocks = [...markdown.matchAll(/^```(?:diagram|chart)[^\n]*\n[\s\S]*?^```\s*$/gm)].map(
	(m) => m[0]
);
const failed = blocks.filter((block) => !renderMarkdown(block, locale).startsWith('<figure'));

// The light pane is a second copy: its ids and the references to them get their own prefix, or
// its markers, gradients and footnote links would point into the dark pane.
const lightHtml = html.replace(
	/\b(id="|url\(#|href="#)([^")]+)/g,
	(_, before: string, id: string) => `${before}light-${id}`
);

// Theme tokens: the `[data-theme]` blocks of the site stylesheet, so the page matches the site.
const siteCss = readFileSync('src/routes/layout.css', 'utf8');
const tokens = [...siteCss.matchAll(/(?::root,\s*)?\[data-theme='(?:dark|light)'\]\s*\{[^}]*\}/g)]
	.map((m) => m[0].replace(':root,', ''))
	.join('\n');
const visualCss = readFileSync('src/lib/content/visual.css', 'utf8');

const page = `<!doctype html>
<html><head><meta charset="utf-8"><title>${basename(file)}</title><style>
${tokens}
:root { --font-sans: system-ui, sans-serif; --font-mono: ui-monospace, monospace; --radius-lg: 12px; }
body { margin: 0; display: grid; grid-template-columns: 1fr 1fr; font-family: var(--font-sans); }
main { background: var(--bg); color: var(--fg); padding: 32px; line-height: 1.7; container-type: inline-size; }
main > * { max-width: 48rem; margin-inline: auto; }
.visual { margin-block: 2em; }
.visual.wide { max-width: 64rem; }
.visual > button { display: block; width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
.visual figcaption { color: var(--muted); font-size: 0.875em; margin-top: 0.5em; }
pre { overflow: auto; background: var(--surface); padding: 1em; border-radius: 8px; }
a { color: var(--accent); }
${visualCss}
</style></head><body>
<main data-theme="dark">${html}</main>
<main data-theme="light">${lightHtml}</main>
</body></html>`;

mkdirSync('.data/visual-preview', { recursive: true });
const out = resolve('.data/visual-preview', basename(file).replace(/\.md$/, '.html'));
writeFileSync(out, page);
console.log(
	`visual-preview: ${blocks.length - failed.length}/${blocks.length} visuals rendered → ${pathToFileURL(out).href}`
);
for (const block of failed) console.log(`  did not render, shows as code: ${block.split('\n')[0]}`);
if (failed.length > 0) process.exitCode = 1;
