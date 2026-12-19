import { describe, expect, it } from 'vite-plus/test';
import { renderMarkdown } from '#lib/content/markdown.ts';
import fixture from './__fixtures__/case-study.md?raw';
import expected from './__fixtures__/case-study.html?raw';

describe('renderMarkdown', () => {
	it('strips raw html', () => {
		const html = renderMarkdown(
			[
				'Before',
				'',
				'<script>alert(1)</script>',
				'',
				'<SCRIPT src="https://evil.example/x.js"></SCRIPT>',
				'',
				'Inline <img src="x" onerror="alert(1)"> and <img src=x onError=alert(2)>',
				'',
				'<div onclick="alert(3)">block</div>',
				'',
				'After'
			].join('\n'),
			'en'
		);

		expect(html).toContain('<p>Before</p>');
		expect(html).toContain('<p>After</p>');
		expect(html).not.toMatch(/<script/i);
		expect(html).not.toMatch(/\son[a-z]+\s*=/i);
		expect(html).not.toContain('alert(');
	});

	it('unsafe protocol', () => {
		expect(renderMarkdown('[x](javascript:alert(1))', 'en')).toBe('<p><a>x</a></p>');
		for (const md of [
			'[x](JaVaScRiPt:alert(1))',
			'[x](javascript&#58;alert(1))',
			'[x](  javascript:alert(1)  )',
			'<javascript:alert(1)>',
			'[x][ref]\n\n[ref]: javascript:alert(1)'
		]) {
			expect(renderMarkdown(md, 'en')).not.toMatch(/href="[^"]*(javascript|&#)/i);
		}
	});

	it('footnote links', () => {
		const html = renderMarkdown(
			'Claim[^1] and another[^note].\n\n[^1]: First.\n\n[^note]: Second.',
			'en'
		);
		const refs = [...html.matchAll(/<a href="#([^"]+)" id="([^"]+)" data-footnote-ref/g)];
		const defIds = [...html.matchAll(/<li id="([^"]+)">/g)].map((m) => m[1]);
		const backrefs = [...html.matchAll(/<a href="#([^"]+)"[^>]*data-footnote-backref/g)].map(
			(m) => m[1]
		);

		expect(refs).toHaveLength(2);
		expect(refs.map((m) => m[1])).toEqual(defIds);
		expect(backrefs).toEqual(refs.map((m) => m[2]));
		expect(html).not.toContain('user-content-user-content-');
	});

	it('colon prose', () => {
		expect(renderMarkdown('Meet at 10:30 in 16:9.', 'en')).toBe('<p>Meet at 10:30 in 16:9.</p>');
	});

	it('callouts', () => {
		expect(renderMarkdown('> [!NOTE]\n> body', 'en')).toBe(
			'<aside class="callout callout-note">\n<p class="callout-title">Note</p>\n<p>body</p>\n</aside>'
		);
		expect(renderMarkdown('> [!NOTE]\n> body', 'pt-BR')).toBe(
			'<aside class="callout callout-note">\n<p class="callout-title">Nota</p>\n<p>body</p>\n</aside>'
		);
		expect(renderMarkdown('> [!TIP]\n> body', 'en')).toMatch(
			/^<aside class="callout callout-tip">\n<p class="callout-title">[^<]+<\/p>\n<p>body<\/p>\n<\/aside>$/
		);
		expect(renderMarkdown('> [!WARNING]\n> body', 'en')).toMatch(
			/^<aside class="callout callout-warning">\n<p class="callout-title">[^<]+<\/p>\n<p>body<\/p>\n<\/aside>$/
		);

		const unknown = renderMarkdown('> [!FOO]\n> body', 'en');
		expect(unknown).toBe('<blockquote>\n<p>[!FOO]\nbody</p>\n</blockquote>');
	});

	it.each([
		['trailing spaces', '> [!NOTE]  \n> body'],
		['a backslash', '> [!NOTE]\\\n> body']
	])('callout marker line ended by a hard break (%s)', (_, source) => {
		expect(renderMarkdown(source, 'en')).toBe(
			'<aside class="callout callout-note">\n<p class="callout-title">Note</p>\n<p>body</p>\n</aside>'
		);
	});

	it('callout marker followed by inline markup on the same line stays a blockquote', () => {
		expect(renderMarkdown('> [!NOTE] *body*', 'en')).toBe(
			'<blockquote>\n<p>[!NOTE] <em>body</em></p>\n</blockquote>'
		);
	});

	it('highlighting', () => {
		const ts = renderMarkdown('```ts\nconst answer: number = 42;\n```', 'en');
		expect(ts).toMatch(/^<pre class="shiki[ "]/);
		const tokens = ts.match(/<span style="[^"]*">/g) ?? [];
		expect(tokens.length).toBeGreaterThan(1);
		for (const token of tokens) expect(token).toMatch(/var\(--shiki-[a-z-]+\)/);
		expect(ts).toContain('answer');
		expect(ts).not.toMatch(/#[0-9a-f]{3,8}\b/i);

		const unknown = renderMarkdown('```klingon\nnuqneH <tlhIngan> & Hol\n```', 'en');
		expect(unknown).toMatch(/^<pre[^>]*><code[^>]*>/);
		expect(unknown.replace(/<[^>]+>/g, '')).toBe('nuqneH &#x3C;tlhIngan> &#x26; Hol');
		expect(unknown).not.toContain('--shiki-token-');
	});

	it('external links', () => {
		const [external, internal] =
			renderMarkdown('[a](https://example.com) and [b](/projects/x)', 'en').match(/<a\b[^>]*>/g) ??
			[];

		expect(external).toContain('href="https://example.com"');
		expect(external).toContain('rel="noopener noreferrer"');
		expect(external).toContain('target="_blank"');
		expect(internal).toBe('<a href="/projects/x">');
	});

	it('images open the image viewer, except inside a link', () => {
		const html = renderMarkdown(
			'![Alone](/media/a.webp) and [![Linked](/media/b.webp)](https://example.com)',
			'en'
		);

		expect(html).toContain(
			'<button type="button" data-zoom aria-haspopup="dialog"><img src="/media/a.webp" alt="Alone"></button>'
		);
		expect(html).toContain('target="_blank"><img src="/media/b.webp" alt="Linked"></a>');
		expect(html.match(/<button/g)).toHaveLength(1);
	});

	it('parity', () => {
		expect(renderMarkdown(fixture, 'en')).toBe(expected);
	});
});
