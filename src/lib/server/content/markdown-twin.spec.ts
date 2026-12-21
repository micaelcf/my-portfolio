import { describe, expect, it } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import {
	bodyToMarkdown,
	periodLabel,
	projectMarkdown,
	projectMarkdownPath
} from './markdown-twin.ts';

const ORIGIN = 'https://example.test';

const CHART = [
	'Before.',
	'',
	'```chart Raw reads grew 16 times; the view barely moved',
	'title: Daily traffic for 30 days',
	'unit: s',
	'Raw log, 169M-row client | 0.24 | muted',
	'View, 637M-row client | 0.09 | accent',
	'```',
	'',
	'After.'
].join('\n');

const DIAGRAM = [
	'Before.',
	'',
	'```diagram wide One request held open becomes a job the browser follows',
	'<svg viewBox="0 0 10 10"><title>The synchronous close</title><rect x="0" y="0" width="1" height="1"/></svg>',
	'```',
	'',
	'After.'
].join('\n');

describe('bodyToMarkdown', () => {
	it('turns a chart into a table under its caption and title, units on the values', () => {
		expect(bodyToMarkdown(CHART, 'en', ORIGIN)).toBe(
			[
				'Before.',
				'',
				'*Raw reads grew 16 times; the view barely moved*',
				'',
				'**Daily traffic for 30 days**',
				'',
				'| Item | Value |',
				'| --- | ---: |',
				'| Raw log, 169M-row client | 0.24 s |',
				'| View, 637M-row client | 0.09 s |',
				'',
				'After.'
			].join('\n')
		);
	});

	it('localizes the table header', () => {
		expect(bodyToMarkdown(CHART, 'pt-BR', ORIGIN)).toContain('| Item | Valor |');
	});

	it('keeps a chart that does not parse as the authored block', () => {
		const broken = '```chart Caption\nlabel | not-a-number\n```';
		expect(bodyToMarkdown(broken, 'en', ORIGIN)).toBe(broken);
	});

	it('replaces a diagram with its caption in italics and never ships the SVG', () => {
		const out = bodyToMarkdown(DIAGRAM, 'en', ORIGIN);
		expect(out).toBe(
			'Before.\n\n*One request held open becomes a job the browser follows*\n\nAfter.'
		);
		expect(out).not.toContain('<svg');
	});

	it('falls back to the SVG title, and drops a diagram that has neither', () => {
		const titled = DIAGRAM.replace(
			' wide One request held open becomes a job the browser follows',
			''
		);
		expect(bodyToMarkdown(titled, 'en', ORIGIN)).toBe(
			'Before.\n\n*The synchronous close*\n\nAfter.'
		);
		const bare = titled.replace('<title>The synchronous close</title>', '');
		expect(bodyToMarkdown(bare, 'en', ORIGIN)).toBe('Before.\n\nAfter.');
	});

	it('escapes Markdown syntax in captions and cells', () => {
		const out = bodyToMarkdown('```chart a *b* [c]\nsnake_case | 1\n```', 'en', ORIGIN);
		expect(out).toContain('*a \\*b\\* \\[c\\]*');
		expect(out).toContain('| snake\\_case | 1 |');
	});

	it('makes root-relative media, links and definitions absolute, nothing else', () => {
		const md = [
			'![Chart](/media/abc123.webp "t") and [![x](/media/def.png)](https://ext.example/a)',
			'[the list](/projects) [anchor](#top) [ext](https://ext.example/) [proto](//cdn.example/x)',
			'',
			'[ref]: /resume',
			'',
			'<img src="/media/ff.webp" alt="">',
			'',
			'```ts',
			"const url = '/media/keep.webp';",
			'```'
		].join('\n');
		expect(bodyToMarkdown(md, 'en', ORIGIN)).toBe(
			[
				'![Chart](https://example.test/media/abc123.webp "t") and [![x](https://example.test/media/def.png)](https://ext.example/a)',
				'[the list](https://example.test/projects) [anchor](#top) [ext](https://ext.example/) [proto](//cdn.example/x)',
				'',
				'[ref]: https://example.test/resume',
				'',
				'<img src="https://example.test/media/ff.webp" alt="">',
				'',
				'```ts',
				"const url = '/media/keep.webp';",
				'```'
			].join('\n')
		);
	});
	it('keeps the `> ` prefixes of raw HTML inside a blockquote while making its URLs absolute', () => {
		const md = '> <p>\n> <img src="/media/a.webp" alt="">\n> </p>\n\nAfter.';
		expect(bodyToMarkdown(md, 'en', ORIGIN)).toBe(
			'> <p>\n> <img src="https://example.test/media/a.webp" alt="">\n> </p>\n\nAfter.'
		);
	});

	it('shifts ATX headings when asked, never past level 6', () => {
		const md = '## Views\n\nText with ## inside.\n\n> ### Quoted\n\n###### Deepest';
		expect(bodyToMarkdown(md, 'en', ORIGIN, 1)).toBe(
			'### Views\n\nText with ## inside.\n\n> #### Quoted\n\n###### Deepest'
		);
		expect(bodyToMarkdown(md, 'en', ORIGIN)).toBe(md);
	});
});

describe('projectMarkdown', () => {
	const doc = { ...fixtureDoc('project'), body: { en: CHART, 'pt-BR': DIAGRAM } };
	const publishedAt = new Date('2026-11-02T10:00:00Z');

	it('opens with the title, pitch and the page facts, then the converted body', () => {
		const md = projectMarkdown({ doc, experience: null, publishedAt }, 'en', ORIGIN, 'Micael Lima');
		const [head] = md.split('\n\n');
		expect(head).toBe(`# ${doc.title.en}`);
		expect(md).toContain(`> ${doc.pitch.en}\n`);
		expect(md).toContain('- Author: Micael Lima\n');
		expect(md).toContain(`- Canonical: ${ORIGIN}/projects/${doc.slug}\n`);
		expect(md).toContain('- Updated: 2026-11-02\n');
		expect(md).toContain(`- Stack: ${doc.stack.join(', ')}`);
		expect(md).toContain(`- Source code: ${doc.links.repo}`);
		expect(md).toContain('| Raw log, 169M-row client | 0.24 s |');
		expect(md.endsWith('After.\n')).toBe(true);
	});

	it('nests under a larger document with titleDepth 2: one level deeper throughout', () => {
		const nested = { ...doc, body: { ...doc.body, en: '## Section\n\nText.' } };
		const md = projectMarkdown(
			{ doc: nested, experience: null, publishedAt },
			'en',
			ORIGIN,
			'Micael Lima',
			2
		);
		expect(md.startsWith(`## ${doc.title.en}\n`)).toBe(true);
		expect(md).toContain('\n### Section\n');
		expect(md).not.toMatch(/^# /m);
	});

	it('points a pt-BR twin at the pt-BR page and body', () => {
		const md = projectMarkdown(
			{ doc, experience: null, publishedAt: null },
			'pt-BR',
			ORIGIN,
			'Micael Lima'
		);
		expect(md.startsWith(`# ${doc.title['pt-BR']}\n`)).toBe(true);
		expect(md).toContain(`- Canônica: ${ORIGIN}/pt/projects/${doc.slug}\n`);
		expect(md).not.toContain('Atualizado em');
		expect(md).toContain('*One request held open becomes a job the browser follows*');
	});

	it('marks a confidential case study and lists no links', () => {
		const confidential = {
			...doc,
			visibility: 'confidential' as const,
			anonymizedCompany: { en: 'A DNS-security SaaS', 'pt-BR': 'Um SaaS de segurança DNS' }
		};
		const md = projectMarkdown(
			{ doc: confidential, experience: null, publishedAt },
			'en',
			ORIGIN,
			'Micael Lima'
		);
		expect(md).toContain('- Company: A DNS-security SaaS\n');
		expect(md).toContain(
			'This work is under NDA, so internal details stay out and there are no public links.'
		);
		expect(md).not.toContain(doc.links.repo!);
	});
});

describe('projectMarkdownPath', () => {
	it('is the page path plus .md in each locale', () => {
		expect(projectMarkdownPath('dns', 'en')).toBe('/projects/dns.md');
		expect(projectMarkdownPath('dns', 'pt-BR')).toBe('/pt/projects/dns.md');
	});
});

describe('periodLabel', () => {
	const month = (iso: string, label: string) => ({ iso, label });

	it('shows a range, an open end as present, and a one-month period once', () => {
		const may = month('2026-05', 'May 2026');
		expect(periodLabel({ start: may, end: month('2026-07', 'Jul 2026') }, 'en')).toBe(
			'May 2026 – Jul 2026'
		);
		expect(periodLabel({ start: may, end: null }, 'en')).toBe('May 2026 – Present');
		expect(periodLabel({ start: may, end: null }, 'pt-BR')).toBe('May 2026 – Atual');
		expect(periodLabel({ start: may, end: may }, 'en')).toBe('May 2026');
	});
});
