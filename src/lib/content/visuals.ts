/**
 * Case-study visuals: a fenced ```diagram block holds hand-drawn SVG, a ```chart block holds bar
 * data drawn here. Each becomes `<figure class="visual">` with the SVG inside the `[data-zoom]`
 * trigger the image viewer opens from, and the rest of the fence line as its caption
 * (`wide` first lets it run wider than the text). Authoring guide: docs/voice/visuals.md.
 *
 * Shorthands (`<node>`, `<group>`, `<step>`, `<icon>`, `<edge>`, `<packet>`) expand into plain SVG
 * first (visual-shapes.ts). Runs after the document sanitizer, so it then sanitizes the SVG itself
 * against a strict schema: only drawing elements, geometry, the class vocabulary of visual.css,
 * same-document references and motion along a path. No scripts, styles, links, foreign content,
 * event handlers, animated references or literal colours.
 */
import type { Element, ElementContent, Properties, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { sanitize, type Schema } from 'hast-util-sanitize';
import { toString } from 'hast-util-to-string';
import { SKIP, visit } from 'unist-util-visit';
import { expandShorthands } from './visual-shapes.ts';

export const VISUAL_COLORS = [
	'accent',
	'ok',
	'bad',
	'warn',
	'info',
	'muted',
	'faint',
	'c1',
	'c2',
	'c3',
	'c4',
	'c5',
	'c6'
] as const;

/** Every class visual.css styles; anything else is dropped. */
export const VISUAL_CLASSES = [
	...VISUAL_COLORS,
	'fill',
	'solid',
	'zone',
	'ghost',
	'dash',
	'thick',
	'thin',
	'sm',
	'lg',
	'xl',
	'b',
	'mono',
	'caps',
	'mid',
	'end',
	'flow',
	'pulse',
	'node',
	'group',
	'ic',
	'on',
	'label-bg',
	'packet'
] as const;

const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?(?:%|em|px)?$/i;
const NUMBER_LIST = /^[-\d.,\se%]+$/i;
const PATH_DATA = /^[\d\s,.\-+eMmLlHhVvCcSsQqTtAaZz]+$/;
const TRANSFORM = /^(?:\s*(?:translate|rotate|scale|skewX|skewY|matrix)\([-\d.,\se]+\)\s*)+$/;
const ID = /^[A-Za-z][\w-]*$/;
const REF = /^url\(#[A-Za-z][\w-]*\)$/;
const PAINT = /^(?:none|currentColor|url\(#[A-Za-z][\w-]*\))$/;
const CLOCK = /^-?\d+(?:\.\d+)?(?:ms|s)$/;
const TIMING = [
	['dur', CLOCK],
	['begin', CLOCK],
	['repeatCount', /^(?:indefinite|\d+(?:\.\d+)?)$/],
	['keyTimes', /^[\d.;\s]+$/],
	['calcMode', 'linear', 'paced', 'spline', 'discrete']
] as [string, ...(string | RegExp)[]][];

const geometry = (...names: string[]) => names.map((name) => [name, NUMBER] as [string, RegExp]);

const SCHEMA: Schema = {
	tagNames: [
		'svg',
		'g',
		'defs',
		'marker',
		'title',
		'desc',
		'rect',
		'circle',
		'ellipse',
		'line',
		'polyline',
		'polygon',
		'path',
		'text',
		'tspan',
		'linearGradient',
		'radialGradient',
		'stop',
		'animateMotion',
		'animate'
	],
	strip: ['script', 'style', 'foreignObject', 'mpath', 'set', 'animateTransform'],
	attributes: {
		'*': [
			['className', ...VISUAL_CLASSES],
			['id', ID],
			['transform', TRANSFORM],
			['fill', PAINT],
			['stroke', PAINT],
			['strokeWidth', NUMBER],
			['strokeDashArray', NUMBER_LIST],
			['strokeLineCap', 'butt', 'round', 'square'],
			['strokeLineJoin', 'miter', 'round', 'bevel'],
			['opacity', NUMBER],
			['fillOpacity', NUMBER],
			['strokeOpacity', NUMBER],
			['markerStart', REF],
			['markerMid', REF],
			['markerEnd', REF],
			['pathLength', NUMBER],
			['ariaHidden', 'true']
		],
		svg: [['viewBox', NUMBER_LIST], 'ariaLabel'],
		rect: geometry('x', 'y', 'width', 'height', 'rx', 'ry'),
		circle: geometry('cx', 'cy', 'r'),
		ellipse: geometry('cx', 'cy', 'rx', 'ry'),
		line: geometry('x1', 'y1', 'x2', 'y2'),
		polyline: [['points', NUMBER_LIST]],
		polygon: [['points', NUMBER_LIST]],
		path: [['d', PATH_DATA]],
		text: [
			...geometry('x', 'y', 'dx', 'dy'),
			['textAnchor', 'start', 'middle', 'end'],
			['dominantBaseline', 'auto', 'middle', 'central', 'hanging']
		],
		tspan: [...geometry('x', 'y', 'dx', 'dy'), ['textAnchor', 'start', 'middle', 'end']],
		marker: [
			['viewBox', NUMBER_LIST],
			...geometry('refX', 'refY', 'markerWidth', 'markerHeight'),
			['orient', /^(?:auto|auto-start-reverse|-?\d+)$/],
			['markerUnits', 'strokeWidth', 'userSpaceOnUse']
		],
		linearGradient: [
			...geometry('x1', 'y1', 'x2', 'y2'),
			['gradientUnits', 'userSpaceOnUse', 'objectBoundingBox']
		],
		radialGradient: [
			...geometry('cx', 'cy', 'r', 'fx', 'fy'),
			['gradientUnits', 'userSpaceOnUse', 'objectBoundingBox']
		],
		stop: geometry('offset'),
		// Motion along a path, and animation of a few harmless numbers: never of references.
		animateMotion: [
			['path', PATH_DATA],
			['rotate', /^(?:auto|auto-reverse|-?\d+(?:\.\d+)?)$/],
			['keyPoints', /^[\d.;\s]+$/],
			...TIMING
		],
		animate: [
			[
				'attributeName',
				'opacity',
				'r',
				'stroke-dashoffset',
				'stroke-width',
				'fill-opacity',
				'stroke-opacity'
			],
			['values', /^[-\d.;\s]+$/],
			['from', NUMBER],
			['to', NUMBER],
			...TIMING
		]
	},
	clobber: [],
	ancestors: {},
	required: {},
	protocols: {}
};

/** `marker-end="url(#arrow)"`, `url(#dot-accent)` and so on, drawn on demand. */
const STANDARD_MARKER = new RegExp(`^(arrow|dot)(?:-(${VISUAL_COLORS.join('|')}))?$`);

function el(tagName: string, properties: Properties, children: ElementContent[] = []): Element {
	return { type: 'element', tagName, properties, children };
}

function standardMarker(id: string): Element | null {
	const match = STANDARD_MARKER.exec(id);
	if (!match) return null;
	const className = ['mk', ...(match[2] ? [match[2]] : [])];
	const arrow = match[1] === 'arrow';
	return el(
		'marker',
		{
			id,
			viewBox: '0 0 10 10',
			refX: arrow ? '9' : '5',
			refY: '5',
			markerWidth: arrow ? '7' : '5',
			markerHeight: arrow ? '7' : '5',
			orient: 'auto-start-reverse'
		},
		[
			arrow
				? el('path', { d: 'M0,0 L10,5 L0,10 z', className })
				: el('circle', { cx: '5', cy: '5', r: '5', className })
		]
	);
}

const REFERENCE = /url\(#([A-Za-z][\w-]*)\)/g;
const MARKER_PROPS = ['markerStart', 'markerMid', 'markerEnd'] as const;

/**
 * Draws the standard markers the SVG uses but doesn't define, then prefixes every id (and the
 * `url(#…)` references to it) so two visuals on one page never collide.
 */
function linkReferences(svg: Element, prefix: string) {
	const defined = new Set<string>();
	const used = new Set<string>();
	visit(svg, 'element', (node) => {
		if (typeof node.properties.id === 'string') defined.add(node.properties.id);
		for (const prop of MARKER_PROPS) {
			const value = node.properties[prop];
			if (typeof value === 'string') for (const [, id] of value.matchAll(REFERENCE)) used.add(id);
		}
	});
	const markers = [...used].flatMap((id) => (defined.has(id) ? [] : (standardMarker(id) ?? [])));
	if (markers.length > 0) {
		svg.children.unshift(el('defs', {}, markers));
		for (const marker of markers) defined.add(marker.properties.id as string);
	}

	visit(svg, 'element', (node) => {
		const props = node.properties;
		if (typeof props.id === 'string') props.id = prefix + props.id;
		for (const [key, value] of Object.entries(props)) {
			if (typeof value !== 'string' || !value.includes('url(#')) continue;
			props[key] = value.replace(REFERENCE, (ref, id: string) =>
				defined.has(id) ? `url(#${prefix}${id})` : ref
			);
		}
	});
}

/** The sanitized root `<svg>` of `source`, or null when there is none or it has no viewBox. */
function parseSvg(source: string): Element | null {
	const parsed = fromHtml(source, { fragment: true });
	const raw = parsed.children.find(
		(node): node is Element => node.type === 'element' && node.tagName === 'svg'
	);
	if (!raw) return null;
	expandShorthands(raw);
	const clean = sanitize(raw, SCHEMA);
	const svg = clean.type === 'root' ? clean.children[0] : clean;
	if (svg?.type !== 'element' || svg.tagName !== 'svg' || !svg.properties.viewBox) return null;
	// An animation whose target the schema refused (`attributeName="href"`, a path that isn't
	// path data) is left empty: drop it rather than ship an inert element.
	visit(svg, 'element', (node, index, parent) => {
		const inert =
			(node.tagName === 'animate' && !node.properties.attributeName) ||
			(node.tagName === 'animateMotion' && !node.properties.path);
		if (!inert || !parent || index === undefined) return;
		parent.children.splice(index, 1);
		return index;
	});
	return svg;
}

/**
 * A chart value as written in either locale: groups of three digits split by `,` or `.` are
 * thousands (`8,400`, `8.400`); otherwise a single `,` is a decimal comma (`0,5`).
 */
function parseValue(shown: string): number {
	const compact = shown.replace(/[\s_]/g, '');
	if (/^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(compact)) return Number(compact.replace(/[.,]/g, ''));
	return Number(compact.replace(',', '.'));
}

const escapeXml = (text: string) =>
	text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type ChartRow = { label: string; shown: string; value: number; color: string };
export type Chart = { title: string; unit: string; max: number; rows: ChartRow[] };

/**
 * A ```chart block's grammar: `label | value | colour?` rows, after optional `title:`, `unit:`
 * and `max:` lines. Null when a row doesn't parse, so the author sees the raw block instead.
 */
export function parseChart(source: string): Chart | null {
	let title = '';
	let unit = '';
	let max = 0;
	const rows: ChartRow[] = [];
	for (const raw of source.split('\n')) {
		const line = raw.trim();
		if (line === '' || line.startsWith('#')) continue;
		const setting = /^(title|unit|max)\s*:\s*(.*)$/i.exec(line);
		if (setting && !line.includes('|')) {
			const key = setting[1].toLowerCase();
			if (key === 'title') title = setting[2];
			else if (key === 'unit') unit = setting[2];
			else max = parseValue(setting[2]);
			continue;
		}
		const [label, shown, color = 'muted', ...rest] = line.split('|').map((cell) => cell.trim());
		if (!label || !shown || rest.length > 0) return null;
		const value = parseValue(shown);
		if (!Number.isFinite(value) || value < 0) return null;
		if (!(VISUAL_COLORS as readonly string[]).includes(color)) return null;
		rows.push({ label, shown, value, color });
	}
	if (rows.length === 0 || !Number.isFinite(max) || max < 0) return null;
	return { title, unit, max, rows };
}

/**
 * A horizontal bar chart (see `parseChart`). Its accessible name carries every row
 * (`label: value unit`), so a screen reader gets the data, not only the title.
 */
export function chartSvg(source: string): string | null {
	const chart = parseChart(source);
	if (chart === null) return null;
	const { title, unit, max, rows } = chart;

	const top = Math.max(max, ...rows.map((row) => row.value)) || 1;
	const width = 720;
	const pad = 16;
	const rowHeight = 40;
	const barHeight = 22;
	const labelWidth = Math.min(
		300,
		Math.max(80, Math.max(...rows.map((row) => row.label.length)) * 7.6 + 16)
	);
	const barX = pad + labelWidth;
	const barSpace = width - barX - pad - 140; // room for the value after the longest bar
	const y0 = pad + (title ? 34 : 0);
	const height = y0 + rows.length * rowHeight + pad;
	const suffix = unit ? ` ${unit}` : '';
	const data = rows.map((row) => `${row.label}: ${row.shown}${suffix}`).join('; ');
	const name = `${title || 'Bar chart'}. ${data}`;

	const parts = [`<svg viewBox="0 0 ${width} ${height}" aria-label="${escapeXml(name)}">`];
	if (title) parts.push(`<text x="${pad}" y="${pad + 14}" class="b">${escapeXml(title)}</text>`);
	parts.push(
		`<line x1="${barX}" y1="${y0}" x2="${barX}" y2="${height - pad}" class="faint thin"/>`
	);
	rows.forEach((row, i) => {
		const cy = y0 + i * rowHeight + rowHeight / 2;
		const w = Math.max(2, (row.value / top) * barSpace);
		parts.push(
			`<text x="${barX - 12}" y="${cy}" dy="0.35em" class="end">${escapeXml(row.label)}</text>`,
			`<rect x="${barX}" y="${cy - barHeight / 2}" width="${w.toFixed(1)}" height="${barHeight}" rx="4" class="solid ${row.color}"/>`,
			`<text x="${(barX + w + 8).toFixed(1)}" y="${cy}" dy="0.35em" class="mono ${row.color}">${escapeXml(row.shown + suffix)}</text>`
		);
	});
	parts.push('</svg>');
	return parts.join('');
}

/** `wide` first, then the caption. */
function parseMeta(meta: unknown): { wide: boolean; caption: string } {
	const text = typeof meta === 'string' ? meta.trim() : '';
	const wide = /^wide(?:\s|$)/.test(text);
	return { wide, caption: (wide ? text.slice(4) : text).trim() };
}

function codeOf(pre: Element): { kind: 'diagram' | 'chart'; code: Element } | null {
	if (pre.tagName !== 'pre') return null;
	const code = pre.children.find(
		(node): node is Element => node.type === 'element' && node.tagName === 'code'
	);
	const classes = code?.properties.className;
	if (!code || !Array.isArray(classes)) return null;
	if (classes.includes('language-diagram')) return { kind: 'diagram', code };
	if (classes.includes('language-chart')) return { kind: 'chart', code };
	return null;
}

/** Trusted: after `rehype-sanitize` (it would strip the figure) and before Shiki (it would colour the code). */
export default function rehypeVisuals() {
	return (tree: Root) => {
		let count = 0;
		visit(tree, 'element', (node, index, parent) => {
			const block = codeOf(node);
			if (!block || parent === undefined || index === undefined) return;
			const source = toString(block.code);
			const svgSource = block.kind === 'chart' ? chartSvg(source) : source;
			const svg = svgSource === null ? null : parseSvg(svgSource);
			if (!svg) return SKIP; // shown as code, so the author sees what didn't render

			const { wide, caption } = parseMeta(block.code.data?.meta);
			count += 1;
			linkReferences(svg, `vz${count}-`);
			const title = svg.children.find(
				(child): child is Element => child.type === 'element' && child.tagName === 'title'
			);
			const label =
				(typeof svg.properties.ariaLabel === 'string' ? svg.properties.ariaLabel : '') ||
				(title && toString(title).trim()) ||
				caption ||
				(block.kind === 'chart' ? 'Bar chart' : 'Diagram');
			svg.properties = {
				viewBox: svg.properties.viewBox,
				className: ['vz'],
				role: 'img',
				ariaLabel: label
			};

			parent.children[index] = el('figure', { className: wide ? ['visual', 'wide'] : ['visual'] }, [
				el('button', { type: 'button', dataZoom: true, ariaHasPopup: 'dialog' }, [svg]),
				...(caption ? [el('figcaption', {}, [{ type: 'text', value: caption }])] : [])
			]);
			return SKIP;
		});
	};
}
