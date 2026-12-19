// Image viewer model: what an image trigger holds, and the zoom/pan geometry of the viewer.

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

/**
 * Reads the image a `[data-zoom]` trigger wraps: a `<picture>` from the media pipeline (cover,
 * gallery, resolved body image) or a plain `<img>` (preview pane, unresolved body image).
 */
export function readZoomImage(trigger: Element): LightboxImage | null {
	const img = trigger.querySelector('img');
	if (!img) return null;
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
