/**
 * The shorthand elements of case-study diagrams, expanded into plain SVG before sanitizing:
 *
 *   <node x y w h icon? label? sub? class?/>   a tinted card with an icon, a label and a subtitle
 *   <group x y w h label? icon? class?/>        a dashed container with a coloured header pill
 *   <step n x y class?/>                        a numbered badge centred on x, y
 *   <icon name x y size? class?/>               an icon from visual-icons.ts, top-left at x, y
 *   <edge d class? label? lx? ly? head? packet? delay?/>
 *                                               an arrow along `d`, an optional label on a
 *                                               backing pill, and an optional travelling packet
 *   <packet d dur? delay? class?/>              a dot travelling along `d`, looping
 *
 * Geometry is in viewBox units. Colour classes (accent, c1…c6, ok, …) colour the whole shape.
 * Authoring guide: docs/voice/visuals.md.
 */
import type { Element, ElementContent, Properties } from 'hast';
import { VISUAL_ICONS } from './visual-icons.ts';

const PALETTE = /^(?:accent|ok|bad|warn|info|muted|faint|c[1-6])$/;

type Attributes = Record<string, string | number | string[]>;

/** An element from geometry in numbers: hast types SVG attributes as strings. */
function el(tagName: string, attributes: Attributes, children: ElementContent[] = []): Element {
	const properties: Properties = {};
	for (const [name, value] of Object.entries(attributes)) {
		properties[name] = typeof value === 'number' ? String(value) : value;
	}
	return { type: 'element', tagName, properties, children };
}

const text = (value: string): ElementContent => ({ type: 'text', value });

/** A numeric attribute, or `fallback` when missing or not a number. */
function num(props: Properties, name: string, fallback = 0): number {
	const value = Number(props[name]);
	return Number.isFinite(value) ? value : fallback;
}

function str(props: Properties, name: string): string {
	const value = props[name];
	return typeof value === 'string' ? value : '';
}

/** The colour classes on a shorthand (the rest of its classes are ignored). */
function colours(props: Properties): string[] {
	const classes = props.className;
	return Array.isArray(classes) ? classes.map(String).filter((c) => PALETTE.test(c)) : [];
}

/** Rough text width at 14 px (Geist averages about 7.2 units per character). */
const textWidth = (value: string, size = 14) => value.length * size * 0.52;

function icon(name: string, x: number, y: number, size: number, classes: string[]): Element {
	// Own keys only: `constructor` or `toString` must draw the unknown-icon square, not throw.
	const paths = Object.hasOwn(VISUAL_ICONS, name) ? VISUAL_ICONS[name] : undefined;
	if (!paths) {
		// Visible, so the author spots the typo in the preview.
		return el('rect', { x, y, width: size, height: size, rx: 4, className: ['ghost', 'bad'] });
	}
	return el(
		'g',
		{ transform: `translate(${x} ${y}) scale(${size / 24})`, className: ['ic', ...classes] },
		paths.map((d) => el('path', { d }))
	);
}

function node(props: Properties): ElementContent[] {
	const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((name) => num(props, name));
	const tone = colours(props);
	const label = str(props, 'label');
	const sub = str(props, 'sub');
	const iconName = str(props, 'icon');
	const out: ElementContent[] = [
		el('rect', { x, y, width: w, height: h, rx: 12, className: ['node', ...tone] })
	];
	const column = iconName !== '' && (str(props, 'layout') === 'col' || h >= 84);
	if (column) {
		const top = y + (h - (sub ? 86 : 66)) / 2;
		out.push(icon(iconName, x + w / 2 - 14, top, 28, tone));
		if (label)
			out.push(el('text', { x: x + w / 2, y: top + 50, className: ['mid', 'b'] }, [text(label)]));
		if (sub)
			out.push(
				el('text', { x: x + w / 2, y: top + 70, className: ['mid', 'sm', 'muted'] }, [text(sub)])
			);
		return out;
	}
	const cy = y + h / 2;
	const left = iconName ? x + 48 : x + w / 2;
	const anchor = iconName ? [] : ['mid'];
	if (iconName) out.push(icon(iconName, x + 14, cy - 12, 24, tone));
	if (label) {
		out.push(
			el('text', { x: left, y: sub ? cy - 3 : cy + 5, className: [...anchor, 'b'] }, [text(label)])
		);
	}
	if (sub) {
		out.push(
			el('text', { x: left, y: cy + 15, className: [...anchor, 'sm', 'muted'] }, [text(sub)])
		);
	}
	return out;
}

function group(props: Properties): ElementContent[] {
	const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((name) => num(props, name));
	const tone = colours(props);
	const label = str(props, 'label');
	const iconName = str(props, 'icon');
	const out: ElementContent[] = [
		el('rect', { x, y, width: w, height: h, rx: 16, className: ['group', ...tone] })
	];
	if (!label) return out;
	const iconSpace = iconName ? 20 : 0;
	const pill = textWidth(label, 12) + iconSpace + 24;
	out.push(
		el('rect', {
			x: x + 16,
			y: y - 13,
			width: pill,
			height: 26,
			rx: 13,
			className: ['solid', ...tone]
		})
	);
	if (iconName) out.push(icon(iconName, x + 26, y - 8, 16, [...tone, 'on']));
	out.push(
		el('text', { x: x + 28 + iconSpace, y: y + 4, className: ['sm', 'b', 'on'] }, [text(label)])
	);
	return out;
}

function step(props: Properties): ElementContent[] {
	const x = num(props, 'x');
	const y = num(props, 'y');
	const tone = colours(props);
	return [
		el('circle', {
			cx: x,
			cy: y,
			r: 12,
			className: ['solid', ...(tone.length ? tone : ['accent'])]
		}),
		el('text', { x, y: y + 4.5, className: ['mid', 'sm', 'b', 'on'] }, [text(str(props, 'n'))])
	];
}

/** A dot looping along `d`; `delay` starts it that far into the loop, so dots never sit at 0,0. */
function packet(d: string, dur: number, delay: number, tone: string[]): Element {
	return el(
		'circle',
		{ r: 4.5, className: ['packet', 'solid', ...(tone.length ? tone : ['accent'])] },
		[
			el('animateMotion', {
				path: d,
				dur: `${dur}s`,
				begin: `${-delay}s`,
				repeatCount: 'indefinite'
			})
		]
	);
}

function edge(props: Properties): ElementContent[] {
	const d = str(props, 'd');
	const tone = colours(props);
	const classes = Array.isArray(props.className) ? props.className.map(String) : [];
	const marker = `url(#arrow${tone[0] ? `-${tone[0]}` : ''})`;
	const head = str(props, 'head');
	const out: ElementContent[] = [
		el('path', {
			d,
			className: classes,
			...(head === 'none' ? {} : { markerEnd: marker }),
			...(head === 'both' ? { markerStart: marker } : {})
		})
	];
	const seconds = num(props, 'packet');
	if (seconds > 0) out.push(packet(d, seconds, num(props, 'delay'), tone));
	const label = str(props, 'label');
	if (label) {
		const lx = num(props, 'lx');
		const ly = num(props, 'ly');
		const width = textWidth(label, 12) + 14;
		out.push(
			el('rect', {
				x: lx - width / 2,
				y: ly - 13,
				width,
				height: 18,
				rx: 9,
				className: ['label-bg']
			}),
			el('text', { x: lx, y: ly, className: ['mid', 'sm', ...tone] }, [text(label)])
		);
	}
	return out;
}

const SHORTHANDS: Record<string, (props: Properties) => ElementContent[]> = {
	node,
	group,
	step,
	edge,
	icon: (props) => [
		icon(
			str(props, 'name'),
			num(props, 'x'),
			num(props, 'y'),
			num(props, 'size', 24),
			colours(props)
		)
	],
	packet: (props) => [
		packet(str(props, 'd'), num(props, 'dur', 2), num(props, 'delay'), colours(props))
	]
};

/** Replaces every shorthand under `parent` with the SVG it stands for, in place. */
export function expandShorthands(parent: Element): void {
	parent.children = parent.children.flatMap((child) => {
		if (child.type !== 'element') return [child];
		const expand = SHORTHANDS[child.tagName];
		if (expand) return expand(child.properties);
		expandShorthands(child);
		return [child];
	});
}
