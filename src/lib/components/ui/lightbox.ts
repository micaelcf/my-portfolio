// Image viewer model: what an image trigger holds, and the zoom/pan geometry of the viewer.

import visualCss from '../../content/visual.css?raw';
import { prefersReducedMotion } from '../../motion/preferences.ts';

/** One image the viewer shows, read back from the page's `<picture>`. */
export type LightboxImage = {
	/** The `<img>` fallback. */
	src: string;
	avif: string | null;
	webp: string | null;
	/** Intrinsic size of the largest variant (the `<img>` width/height, else its loaded size). */
	width: number;
	height: number;
	alt: string;
	/** The variant the page already loaded, shown while the full-size one arrives. */
	placeholder: string;
};

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
/** `scale` 1 = the image fitted to the stage; `x`/`y` = its centre's offset from the stage centre. */
export type View = { scale: number; x: number; y: number };

export const FIT: View = { scale: 1, x: 0, y: 0 };

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A visual is drawn at this multiple of its viewBox, so a click zooms into crisp detail. */
const SVG_SCALE = 3;
/** Page tokens visual.css reads, resolved into the image: it can't see the page's theme. */
const SVG_TOKENS = [
	'--bg',
	'--surface',
	'--surface-2',
	'--fg',
	'--muted',
	'--faint',
	'--border',
	'--accent',
	'--viz-ok',
	'--viz-bad',
	'--viz-warn',
	'--viz-info',
	'--viz-1',
	'--viz-2',
	'--viz-3',
	'--viz-4',
	'--viz-5',
	'--viz-6',
	'--font-sans',
	'--font-mono'
];

/** The page's Latin font files (Portuguese included), which a zoomed visual embeds. */
const ZOOM_FONTS = [
	{ family: 'Geist', url: '/fonts/geist-latin-wght-normal.woff2' },
	{ family: 'Geist Mono', url: '/fonts/geist-mono-latin-wght-normal.woff2' }
];
/** `@font-face` rules with the fonts inlined, once `primeZoomFonts` has read them. */
let zoomFontCss = '';
let zoomFontsLoading: Promise<void> | null = null;

function woff2DataUrl(bytes: Uint8Array): string {
	let binary = '';
	// In chunks: spreading a whole font into fromCharCode overflows the argument limit.
	for (let at = 0; at < bytes.length; at += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
	}
	return `data:font/woff2;base64,${btoa(binary)}`;
}

/**
 * Reads the page fonts (already in the HTTP cache) once, so a zoomed visual draws in Geist: an SVG
 * shown as an `<img>` can't load external fonts, and a fallback font changes every text width. A
 * failure leaves the fallback in place and allows a later retry.
 */
export function primeZoomFonts(): Promise<void> {
	zoomFontsLoading ??= Promise.all(
		ZOOM_FONTS.map(async ({ family, url }) => {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
			const src = woff2DataUrl(new Uint8Array(await response.arrayBuffer()));
			return `@font-face{font-family:'${family}';font-weight:100 900;src:url(${src}) format('woff2')}`;
		})
	)
		.then((rules) => {
			zoomFontCss = rules.join('');
		})
		.catch(() => {
			zoomFontsLoading = null;
		});
	return zoomFontsLoading;
}

/**
 * A case-study visual (`svg.vz`) as a standalone SVG image: its stylesheet, the page's fonts (once
 * `primeZoomFonts` has read them) and the page's resolved theme go inside, on a card-coloured
 * backdrop with a margin around the drawing.
 */
function readZoomSvg(trigger: Element, svg: SVGSVGElement): LightboxImage | null {
	const box = svg.viewBox.baseVal;
	if (!box?.width || !box.height) return null;
	const pad = box.width * 0.04;
	const width = box.width + 2 * pad;
	const height = box.height + 2 * pad;
	const theme = getComputedStyle(svg);
	const clone = svg.cloneNode(true) as SVGSVGElement;
	clone.setAttribute('xmlns', SVG_NS);
	clone.setAttribute('viewBox', `${box.x - pad} ${box.y - pad} ${width} ${height}`);
	clone.setAttribute('width', String(width * SVG_SCALE));
	clone.setAttribute('height', String(height * SVG_SCALE));
	clone.setAttribute(
		'style',
		SVG_TOKENS.map((token) => `${token}:${theme.getPropertyValue(token)}`).join(';')
	);
	const style = document.createElementNS(SVG_NS, 'style');
	style.textContent = zoomFontCss + visualCss;
	const backdrop = document.createElementNS(SVG_NS, 'rect');
	for (const [name, value] of Object.entries({ x: box.x - pad, y: box.y - pad, width, height })) {
		backdrop.setAttribute(name, String(value));
	}
	backdrop.setAttribute('style', 'fill:var(--surface);stroke:none');
	clone.prepend(style, backdrop);
	// An image can't be paused: a still visual drops its travelling packets instead.
	if (prefersReducedMotion())
		for (const moving of clone.querySelectorAll('.packet')) moving.remove();
	const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
	return {
		src,
		avif: null,
		webp: null,
		width: width * SVG_SCALE,
		height: height * SVG_SCALE,
		alt:
			trigger.closest('figure')?.querySelector('figcaption')?.textContent?.trim() ||
			(svg.getAttribute('aria-label') ?? ''),
		placeholder: src
	};
}

/**
 * Reads the image a `[data-zoom]` trigger wraps: a `<picture>` from the media pipeline (cover,
 * gallery, resolved body image), a plain `<img>` (preview pane, unresolved body image) or a
 * case-study visual's `<svg>`.
 */
export function readZoomImage(trigger: Element): LightboxImage | null {
	const img = trigger.querySelector('img');
	if (!img) {
		const svg = trigger.querySelector<SVGSVGElement>('svg.vz');
		return svg ? readZoomSvg(trigger, svg) : null;
	}
	const width = Number(img.getAttribute('width')) || img.naturalWidth;
	const height = Number(img.getAttribute('height')) || img.naturalHeight;
	if (!width || !height) return null;
	return {
		src: img.src,
		avif: trigger.querySelector('source[type="image/avif"]')?.getAttribute('srcset') ?? null,
		webp: trigger.querySelector('source[type="image/webp"]')?.getAttribute('srcset') ?? null,
		width,
		height,
		alt: img.alt,
		placeholder: img.currentSrc || img.src
	};
}

/** The largest size with the image's aspect ratio that fits `box`. */
export function containSize(image: Size, box: Size): Size {
	const k = Math.min(box.width / image.width, box.height / image.height);
	return { width: image.width * k, height: image.height * k };
}

/**
 * The scale a click zooms to: the image at its natural size (one image pixel per CSS pixel), but
 * at least twice the fitted size, so the click always shows detail.
 */
export function detailScale(image: Size, fit: Size): number {
	return Math.max(image.width / fit.width, 2);
}

/** Pan limits: a zoomed image never leaves a gap at a stage edge, and stays centred on an axis it does not overflow. */
export function clampView(view: View, fit: Size, stage: Size): View {
	const maxX = Math.max(0, (fit.width * view.scale - stage.width) / 2);
	const maxY = Math.max(0, (fit.height * view.scale - stage.height) / 2);
	return {
		scale: view.scale,
		x: Math.min(maxX, Math.max(-maxX, view.x)),
		y: Math.min(maxY, Math.max(-maxY, view.y))
	};
}

/**
 * Rescales to `scale` (kept within 1..`max`) around `point`, an offset from the stage centre, so
 * the image detail under it stays under it.
 */
export function zoomAt(
	view: View,
	scale: number,
	point: Point,
	fit: Size,
	stage: Size,
	max: number
): View {
	const next = Math.min(max, Math.max(1, scale));
	const k = next / view.scale;
	return clampView(
		{ scale: next, x: point.x - (point.x - view.x) * k, y: point.y - (point.y - view.y) * k },
		fit,
		stage
	);
}
