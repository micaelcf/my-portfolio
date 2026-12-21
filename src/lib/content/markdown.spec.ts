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

const diagram = (svg: string, meta = '') =>
	`\`\`\`diagram${meta ? ` ${meta}` : ''}\n${svg}\n\`\`\``;

describe('visuals', () => {
	it('a diagram keeps drawing markup only: no script, style, handler, link, foreign content or literal colour', () => {
		const html = renderMarkdown(
			diagram(
				'<svg viewBox="0 0 100 50" onload="alert(1)" style="position:fixed" width="9999">' +
					'<script>alert(2)</script><style>body{display:none}</style>' +
					'<foreignObject><div>html</div></foreignObject>' +
					'<a href="javascript:alert(3)"><rect x="1" y="1" width="10" height="10" fill="red" stroke="url(javascript:x)" class="accent fixed inset-0" onclick="alert(4)"/></a>' +
					'<use href="https://evil.example/x.svg#a"/><image href="https://evil.example/x.png"/>' +
					'<animate attributeName="href" to="javascript:alert(5)"/>' +
					'<text x="5" y="5" class="mid">A &amp; B</text></svg>'
			),
			'en'
		);

		expect(html).toContain(
			'<svg viewBox="0 0 100 50" class="vz" role="img" aria-label="Diagram"><rect x="1" y="1" width="10" height="10" class="accent"></rect><text x="5" y="5" class="mid">A &#x26; B</text></svg>'
		);
		expect(html).not.toMatch(/script|style|onload|onclick|foreignObject|href|animate|alert|red/i);
	});

	it('ids are prefixed per visual, so markers and gradients of two diagrams never collide', () => {
		const svg =
			'<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs>' +
			'<rect width="5" height="5" fill="url(#g)"/><path d="M0 0 L5 5" marker-end="url(#arrow-ok)"/>' +
			'<path d="M0 5 L5 0" marker-end="url(#missing)"/></svg>';
		const html = renderMarkdown(`${diagram(svg)}\n\n${diagram(svg)}`, 'en');

		for (const n of [1, 2]) {
			expect(html).toContain(`<linearGradient id="vz${n}-g">`);
			expect(html).toContain(`fill="url(#vz${n}-g)"`);
			expect(html).toContain(`<marker id="vz${n}-arrow-ok"`);
			expect(html).toContain(`marker-end="url(#vz${n}-arrow-ok)"`);
		}
		expect(html.match(/<marker /g)).toHaveLength(2);
		expect(html).toContain('marker-end="url(#missing)"');
	});

	it('figure: caption from the fence line, `wide` as a flag, the svg inside the viewer trigger', () => {
		const html = renderMarkdown(
			diagram('<svg viewBox="0 0 10 10"><title>Fan-out</title></svg>', 'wide Four lenders at once'),
			'en'
		);

		expect(html).toBe(
			'<figure class="visual wide"><button type="button" data-zoom aria-haspopup="dialog"><svg viewBox="0 0 10 10" class="vz" role="img" aria-label="Fan-out"><title>Fan-out</title></svg></button><figcaption>Four lenders at once</figcaption></figure>'
		);
	});

	it('a block that cannot render stays visible as code', () => {
		for (const md of [
			diagram('<svg><rect width="1" height="1"/></svg>'), // no viewBox
			diagram('<p>not svg</p>'),
			'```chart\nLabel | not a number\n```',
			'```chart\nLabel | 3 | pink\n```',
			'```chart\ntitle: no rows\n```'
		]) {
			const html = renderMarkdown(md, 'en');
			expect(html).toMatch(/^<pre/);
			expect(html).not.toContain('<figure');
		}
	});

	it('a chart draws one bar per row, scaled to the largest value or `max`', () => {
		const html = renderMarkdown(
			'```chart Lower is better\ntitle: p95 latency\nunit: ms\nmax: 1000\nBefore | 8,400\nAfter | 1.200 | accent\nCached | 0,5 | ok\n```',
			'en'
		);

		expect(html).toContain(
			'aria-label="p95 latency. Before: 8,400 ms; After: 1.200 ms; Cached: 0,5 ms"'
		);
		expect(html).toContain('<figcaption>Lower is better</figcaption>');
		const widths = [...html.matchAll(/<rect [^>]*width="([\d.]+)"[^>]*class="solid (\w+)"/g)];
		expect(widths.map((m) => m[2])).toEqual(['muted', 'accent', 'ok']);
		expect(Number(widths[0][1]) / Number(widths[1][1])).toBeCloseTo(7, 1);
		expect(Number(widths[2][1])).toBe(2); // 0.5 of 8,400 is under the 2-unit floor
		expect(html).toContain('8,400 ms');
		expect(html).toContain('1.200 ms');
		expect(html).toContain('0,5 ms');
	});

	it('a chart `max` above every row is the scale, so the bars shrink against it', () => {
		const firstBar = (chart: string) =>
			Number(/<rect [^>]*width="([\d.]+)"[^>]*class="solid/.exec(renderMarkdown(chart, 'en'))?.[1]);
		const rows = 'A | 8,400\nB | 4,200\n```';

		const fitted = firstBar(`\`\`\`chart\n${rows}`);
		const scaled = firstBar(`\`\`\`chart\nmax: 16,800\n${rows}`);

		expect(scaled).toBeCloseTo(fitted / 2, 1);
	});
});
