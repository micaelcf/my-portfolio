import type { Code, Nodes, Root } from 'mdast';
import { fromHtml } from 'hast-util-from-html';
import { toString } from 'hast-util-to-string';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { Locale } from '#lib/content/docs.ts';
import { toProjectCardVM, type PeriodVM } from '#lib/content/view-models.ts';
import { parseChart, type Chart } from '#lib/content/visuals.ts';
import { pagePath } from '#lib/components/public/links.ts';
import type { DiscoveryProject } from './discovery.ts';

/**
 * Markdown twins of the case studies (`/projects/<slug>.md`): the HTML page's facts as a labelled
 * list, then the body as authored, with the site's ```chart / ```diagram fences turned into
 * Markdown a reader can use and root-relative URLs made absolute.
 */

type Labels = {
	author: string;
	canonical: string;
	updated: string;
	role: string;
	period: string;
	present: string;
	company: string;
	stack: string;
	live: string;
	source: string;
	confidential: string;
	chart: [item: string, value: string];
};

// Same words as the case-study page (msgids in src/locales/*.po). Plain `.ts`: outside wuchale.
const t: Record<Locale, Labels> = {
	en: {
		author: 'Author',
		canonical: 'Canonical',
		updated: 'Updated',
		role: 'Role',
		period: 'Period',
		present: 'Present',
		company: 'Company',
		stack: 'Stack',
		live: 'Live site',
		source: 'Source code',
		confidential:
			'This work is under NDA, so internal details stay out and there are no public links.',
		chart: ['Item', 'Value']
	},
	'pt-BR': {
		author: 'Autor',
		canonical: 'Canônica',
		updated: 'Atualizado em',
		role: 'Função',
		period: 'Período',
		present: 'Atual',
		company: 'Empresa',
		stack: 'Tecnologias',
		live: 'Site no ar',
		source: 'Código-fonte',
		confidential:
			'Este trabalho está sob NDA, então os detalhes internos ficam de fora e não há links públicos.',
		chart: ['Item', 'Valor']
	}
};

/** "Dec 2025 – Jul 2026", "May 2026 – Present", or one month when it starts and ends in it. */
export function periodLabel({ start, end }: PeriodVM, locale: Locale): string {
	if (end?.iso === start.iso) return start.label;
	return `${start.label} – ${end?.label ?? t[locale].present}`;
}

/** Root-relative path of a case study's Markdown twin (`/projects/x.md`, `/pt/projects/x.md`). */
export function projectMarkdownPath(slug: string, locale: Locale): string {
	return `${pagePath({ route: 'project', slug }, locale)}.md`;
}

/** Text shown literally (captions, chart cells): no emphasis, code or table syntax. */
const literal = (text: string) => text.replace(/[\\`*_[\]|<]/g, (c) => `\\${c}`);

const parser = unified().use(remarkParse).use(remarkGfm).freeze();

/** `wide` first, then the caption (as `rehypeVisuals` reads the fence line). */
function captionOf(meta: string | null | undefined): string {
	const text = meta?.trim() ?? '';
	return (/^wide(?:\s|$)/.test(text) ? text.slice(4) : text).trim();
}

function chartMarkdown(chart: Chart, caption: string, locale: Locale): string {
	const [item, value] = t[locale].chart;
	const suffix = chart.unit ? ` ${chart.unit}` : '';
	return [
		...(caption ? [`*${literal(caption)}*`, ''] : []),
		...(chart.title ? [`**${literal(chart.title)}**`, ''] : []),
		`| ${item} | ${value} |`,
		'| --- | ---: |',
		...chart.rows.map((row) => `| ${literal(row.label)} | ${literal(row.shown + suffix)} |`)
	].join('\n');
}

const SVG_TITLE = /<title\b[^>]*>([\s\S]*?)<\/title>/i;

/** A diagram's caption, else its SVG `<title>`, as an italic line; empty when it has neither. */
function diagramMarkdown(source: string, caption: string): string {
	const title = SVG_TITLE.exec(source);
	const text = caption || (title ? toString(fromHtml(title[1], { fragment: true })).trim() : '');
	return text ? `*${literal(text)}*` : '';
}

/** The fence as Markdown, or null to keep it (other languages, or a chart that doesn't parse). */
function visualMarkdown(node: Code, locale: Locale): string | null {
	const caption = captionOf(node.meta);
	if (node.lang === 'diagram') return diagramMarkdown(node.value, caption);
	if (node.lang !== 'chart') return null;
	const chart = parseChart(node.value);
	return chart ? chartMarkdown(chart, caption, locale) : null;
}

type Edit = { start: number; end: number; text: string };

/** Where `url` sits in its node's source, searched after `marker` (the last one for links). */
function urlEdit(
	md: string,
	node: Nodes,
	url: string,
	marker: string,
	origin: string
): Edit | null {
	const start = node.position?.start.offset;
	const end = node.position?.end.offset;
	if (start === undefined || end === undefined) return null;
	const source = md.slice(start, end);
	const at = source.indexOf(url, source.lastIndexOf(marker));
	if (at === -1) return null; // written escaped or encoded: left relative
	return { start: start + at, end: start + at + url.length, text: new URL(url, origin).href };
}

/**
 * A case-study body for Markdown readers: ```chart → `Item | Value` table under its caption,
 * ```diagram → its caption as an italic line (never the SVG), root-relative links, images
 * (`/media/<hash>.<ext>`) and raw-HTML `src`/`href` → absolute URLs on `origin`, and every `#`
 * heading `headingShift` levels deeper (up to `######`). Everything else stays byte for byte as
 * authored.
 */
export function bodyToMarkdown(
	md: string,
	locale: Locale,
	origin: string,
	headingShift = 0
): string {
	const tree: Root = parser.parse(md);
	const edits: Edit[] = [];
	visit(tree, (node) => {
		const start = node.position?.start.offset;
		const end = node.position?.end.offset;
		if (start === undefined || end === undefined) return;
		if (node.type === 'code') {
			const text = visualMarkdown(node, locale);
			if (text === null) return SKIP;
			// A dropped diagram takes its blank line with it.
			const tail = text === '' ? (/^\n*/.exec(md.slice(end))?.[0].length ?? 0) : 0;
			edits.push({ start, end: end + Math.min(tail, 2), text });
			return SKIP;
		}
		if (node.type === 'html') {
			// On the source, not `node.value`: inside a blockquote or list the source keeps the `> `
			// and indent prefixes that `value` strips.
			const source = md.slice(start, end);
			const text = source.replace(
				/(\s(?:src|href)=["'])\/(?!\/)/gi,
				(_, attr: string) => `${attr}${origin}/`
			);
			if (text !== source) edits.push({ start, end, text });
			return;
		}
		if (node.type === 'heading' && headingShift > 0 && md[start] === '#') {
			const shift = Math.min(headingShift, 6 - node.depth);
			if (shift > 0) edits.push({ start, end: start, text: '#'.repeat(shift) });
		}
		if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') return;
		if (!node.url.startsWith('/') || node.url.startsWith('//')) return;
		const edit = urlEdit(md, node, node.url, node.type === 'definition' ? ']:' : '](', origin);
		if (edit) edits.push(edit);
	});
	let out = md;
	for (const edit of edits.sort((a, b) => b.start - a.start))
		out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
	return out;
}

/**
 * The whole twin: `# title`, the pitch, a labelled list of what the page header shows (author,
 * canonical URL, publish date, role, period, company, stack, links), the metrics, then the body.
 * `titleDepth: 2` nests it in a larger document: `## title`, body headings one level deeper.
 */
export function projectMarkdown(
	{ doc, experience, publishedAt }: DiscoveryProject,
	locale: Locale,
	origin: string,
	author: string,
	titleDepth: 1 | 2 = 1
): string {
	const l = t[locale];
	const vm = toProjectCardVM(doc, locale, () => null, experience);
	const canonical = new URL(pagePath({ route: 'project', slug: doc.slug }, locale), origin).href;
	const facts = [
		`- ${l.author}: ${author}`,
		`- ${l.canonical}: ${canonical}`,
		...(publishedAt ? [`- ${l.updated}: ${publishedAt.toISOString().slice(0, 10)}`] : []),
		`- ${l.role}: ${vm.role}`,
		`- ${l.period}: ${periodLabel(vm.period, locale)}`,
		...(vm.company ? [`- ${l.company}: ${vm.company}`] : []),
		...(vm.stack.length > 0 ? [`- ${l.stack}: ${vm.stack.join(', ')}`] : []),
		...(vm.links.live ? [`- ${l.live}: ${vm.links.live}`] : []),
		...(vm.links.repo ? [`- ${l.source}: ${vm.links.repo}`] : [])
	];
	const metrics = doc.metrics.map((m) => `- **${m.value}** ${m.label[locale]}`);
	return [
		`${'#'.repeat(titleDepth)} ${vm.title}`,
		`> ${vm.pitch}`,
		facts.join('\n'),
		...(vm.confidential ? [l.confidential] : []),
		...(metrics.length > 0 ? [metrics.join('\n')] : []),
		bodyToMarkdown(doc.body[locale], locale, origin, titleDepth - 1).trim()
	]
		.join('\n\n')
		.concat('\n');
}
