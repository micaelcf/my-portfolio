<!--
	Full-screen image viewer on the native modal `<dialog>`: the browser traps focus in it, makes the
	page inert and closes it on Escape. Each image shows at its largest variant, fitted to the
	screen; the page's already loaded variant stands in until it arrives. Click or tap the image to
	zoom to its natural size there and again to fit; the wheel, a pinch, the zoom button and +/-
	zoom too. A zoomed image pans by dragging or with the arrow keys. Unzoomed, the arrows, the side
	buttons and a horizontal swipe go to the previous/next image (wrapping). A click or tap off the
	image closes it. The opened image grows out of its place on the page; with reduced motion nothing
	animates.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from '#lib/motion/preferences.ts';
	import CloseIcon from '~icons/mingcute/close-line';
	import LeftIcon from '~icons/mingcute/left-line';
	import RightIcon from '~icons/mingcute/right-line';
	import ZoomInIcon from '~icons/mingcute/zoom-in-line';
	import ZoomOutIcon from '~icons/mingcute/zoom-out-line';
	import {
		clampView,
		containSize,
		detailScale,
		FIT,
		zoomAt,
		type LightboxImage,
		type Point,
		type View
	} from './lightbox.ts';

	interface Props {
		images: LightboxImage[];
		/** The image shown. */
		index?: number;
		/** Where the opened image sits on the page: it grows from there. */
		from?: DOMRect;
		/** Runs once the dialog closed, with the image it showed last. */
		onclose: (index: number) => void;
	}

	let { images, index = $bindable(0), from, onclose }: Props = $props();

	/** Room kept around the fitted image for the toolbar, the caption and the side buttons. */
	const PAD_Y = 64;
	const SWIPE = 60;
	const PAN_STEP = 96;

	const captionId = $props.id();
	let dialog: HTMLDialogElement;
	let img = $state<HTMLImageElement>();
	// The stage is the whole viewport. Measured from the window, not the stage: the dialog only
	// opens on mount, and a closed one measures 0.
	let stageWidth = $state(0);
	let stageHeight = $state(0);
	/** The view as last set; `view` is what shows. */
	let requested = $state<View>(FIT);
	/** Discrete moves (tap, keys, buttons, swipe snap-back) glide; drags, pinches and the wheel follow at once. */
	let smooth = $state(false);
	let grabbing = $state(false);
	let loaded = $state(false);

	const image = $derived(images[index]);
	const stage = $derived({ width: stageWidth, height: stageHeight });
	const fit = $derived(
		containSize(image, {
			width: Math.max(1, stageWidth - 2 * (stageWidth >= 640 ? 80 : 12)),
			height: Math.max(1, stageHeight - 2 * PAD_Y)
		})
	);
	const detail = $derived(detailScale(image, fit));
	// A resize or a rotation changes the stage and the fit under a zoomed view: its pan stays
	// inside the current bounds. Unzoomed it is left as set, so a swipe in progress follows the
	// finger past the edges.
	const view = $derived(requested.scale > 1 ? clampView(requested, fit, stage) : requested);
	const zoomed = $derived(view.scale > 1);

	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- gesture bookkeeping, never rendered
	const pointers = new Map<number, Point>();
	let drag: { start: Point; view: View; target: EventTarget | null; moved: boolean } | null = null;
	let pinch: { distance: number; mid: Point; view: View } | null = null;

	onMount(() => {
		const root = document.documentElement;
		const { overflow } = root.style;
		root.style.overflow = 'hidden';
		dialog.showModal();
		if (from && img && !prefersReducedMotion()) {
			const dx = from.left + from.width / 2 - stageWidth / 2;
			const dy = from.top + from.height / 2 - stageHeight / 2;
			img.animate(
				[{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / fit.width})` }, {}],
				{ duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
			);
		}
		return () => {
			root.style.overflow = overflow;
		};
	});

	function show(next: View, glide: boolean) {
		smooth = glide;
		requested = clampView(next, fit, stage);
	}

	function zoomTo(scale: number, point: Point = { x: 0, y: 0 }, glide = true) {
		smooth = glide;
		requested = zoomAt(view, scale, point, fit, stage, detail * 2);
	}

	function step(delta: number) {
		if (images.length < 2) return;
		index = (index + delta + images.length) % images.length;
		loaded = false;
		show(FIT, false);
	}

	/** Pointer position as an offset from the stage centre. */
	function local(event: MouseEvent): Point {
		return { x: event.clientX - stageWidth / 2, y: event.clientY - stageHeight / 2 };
	}

	function pinchOf(): { distance: number; mid: Point } {
		const [a, b] = [...pointers.values()];
		return {
			distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
			mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
		};
	}

	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		pointers.set(event.pointerId, local(event));
		if (pointers.size === 2) {
			pinch = { ...pinchOf(), view: { ...view } };
			drag = null;
		} else if (pointers.size === 1) {
			drag = { start: local(event), view: { ...view }, target: event.target, moved: false };
		}
	}

	function pointermove(event: PointerEvent) {
		if (!pointers.has(event.pointerId)) return;
		const point = local(event);
		pointers.set(event.pointerId, point);
		if (pinch && pointers.size >= 2) {
			const { distance, mid } = pinchOf();
			const scaled = zoomAt(
				pinch.view,
				(pinch.view.scale * distance) / pinch.distance,
				pinch.mid,
				fit,
				stage,
				detail * 2
			);
			show(
				{ ...scaled, x: scaled.x + mid.x - pinch.mid.x, y: scaled.y + mid.y - pinch.mid.y },
				false
			);
		} else if (drag) {
			const dx = point.x - drag.start.x;
			const dy = point.y - drag.start.y;
			if (!drag.moved && Math.hypot(dx, dy) < 6) return;
			drag.moved = true;
			grabbing = true;
			if (drag.view.scale > 1) {
				show({ ...drag.view, x: drag.view.x + dx, y: drag.view.y + dy }, false);
			} else if (images.length > 1) {
				// Unzoomed, the image follows a horizontal swipe; it is not clamped (it fits).
				smooth = false;
				requested = { ...FIT, x: dx };
			}
		}
	}

	function pointerup(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return;
		grabbing = false;
		if (pinch) {
			if (pointers.size < 2) pinch = null;
			if (view.scale < 1.05) show(FIT, true);
			return;
		}
		if (!drag || pointers.size > 0) return;
		const { moved, target, view: before } = drag;
		drag = null;
		if (event.type === 'pointercancel') {
			if (before.scale === 1) show(FIT, true);
		} else if (!moved) {
			tap(target, local(event));
		} else if (before.scale === 1 && Math.abs(view.x) > SWIPE) {
			step(view.x < 0 ? 1 : -1);
		} else if (before.scale === 1) {
			show(FIT, true);
		}
	}

	function tap(target: EventTarget | null, point: Point) {
		if (target !== img) dialog.close();
		else if (zoomed) show(FIT, true);
		else zoomTo(detail, point);
	}

	function wheel(event: WheelEvent) {
		event.preventDefault();
		// Trackpad pinches arrive as ctrl+wheel with small deltas; line-mode deltas count as 16 px.
		const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
		zoomTo(view.scale * Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.002)), local(event), false);
	}

	function keydown(event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		// Moves the image the opposite way, so the arrow reveals what lies in its direction.
		const pan = (x: number, y: number) => () =>
			show({ ...view, x: view.x + x * PAN_STEP, y: view.y + y * PAN_STEP }, true);
		// Key names as identifiers, not string literals: wuchale would extract them as copy.
		const keys: Record<string, () => void> = {
			...(zoomed
				? {
						ArrowLeft: pan(1, 0),
						ArrowRight: pan(-1, 0),
						ArrowUp: pan(0, 1),
						ArrowDown: pan(0, -1)
					}
				: { ArrowLeft: () => step(-1), ArrowRight: () => step(1) }),
			'+': () => zoomTo(view.scale * 1.5),
			'=': () => zoomTo(view.scale * 1.5),
			'-': () => zoomTo(view.scale / 1.5),
			'0': () => show(FIT, true)
		};
		const action = keys[event.key];
		if (!action) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window bind:innerWidth={stageWidth} bind:innerHeight={stageHeight} />

<dialog
	bind:this={dialog}
	class="lightbox"
	aria-modal="true"
	aria-labelledby={image.alt ? captionId : undefined}
	aria-label={image.alt ? undefined : 'Image viewer'}
	onclose={() => onclose(index)}
	onkeydown={keydown}
>
	<figure>
		<!-- Pointer gestures only: the keys and buttons cover every one of them. -->
		<div
			class="stage"
			role="presentation"
			onpointerdown={pointerdown}
			onpointermove={pointermove}
			onpointerup={pointerup}
			onpointercancel={pointerup}
			onwheel={wheel}
		>
			{#key index}
				<picture>
					{#if image.avif}
						<source type="image/avif" srcset={image.avif} sizes="{image.width}px" />
					{/if}
					{#if image.webp}
						<source type="image/webp" srcset={image.webp} sizes="{image.width}px" />
					{/if}
					<img
						bind:this={img}
						class={['photo', { smooth, zoomed, grabbing }]}
						src={image.src}
						alt={image.alt}
						width={image.width}
						height={image.height}
						draggable="false"
						style:width="{fit.width * view.scale}px"
						style:height="{fit.height * view.scale}px"
						style:translate="calc(-50% + {view.x}px) calc(-50% + {view.y}px)"
						style:background-image={loaded ? undefined : `url("${image.placeholder}")`}
						onload={() => (loaded = true)}
					/>
				</picture>
			{/key}
		</div>
		{#if image.alt}
			<figcaption id={captionId} class="caption text-sm text-pretty text-white/85">
				<span>{image.alt}</span>
			</figcaption>
		{/if}
	</figure>

	{#snippet stepButtons(placement: string)}
		<button
			type="button"
			class={['control', placement]}
			aria-label="Previous image"
			onclick={() => step(-1)}
		>
			<LeftIcon aria-hidden="true" />
		</button>
		<button
			type="button"
			class={['control', placement]}
			aria-label="Next image"
			onclick={() => step(1)}
		>
			<RightIcon aria-hidden="true" />
		</button>
	{/snippet}

	<div class="toolbar">
		{#if images.length > 1}
			<p class="px-2 font-mono text-xs text-white/75 tabular-nums" aria-live="polite">
				{index + 1} / {images.length}
			</p>
			<!-- Narrow screens: the arrows join the toolbar instead of covering the image. -->
			{@render stepButtons('narrow')}
		{/if}
		<button
			type="button"
			class="control end"
			aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
			onclick={() => (zoomed ? show(FIT, true) : zoomTo(detail))}
		>
			{#if zoomed}<ZoomOutIcon aria-hidden="true" />{:else}<ZoomInIcon aria-hidden="true" />{/if}
		</button>
		<!-- svelte-ignore a11y_autofocus (a modal dialog moves focus into itself; Close is the safe landing) -->
		<button
			type="button"
			class="control"
			aria-label="Close"
			autofocus
			onclick={() => dialog.close()}
		>
			<CloseIcon aria-hidden="true" />
		</button>
	</div>

	{#if images.length > 1}
		<div class="sides">
			{@render stepButtons('')}
		</div>
	{/if}
</dialog>

<style>
	.lightbox {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		margin: 0;
		border: 0;
		padding: 0;
		overflow: hidden;
		overscroll-behavior: contain;
		background: transparent;
		color: white;
	}

	.lightbox::backdrop {
		background: rgb(0 0 0 / 0.94);
		backdrop-filter: blur(6px);
	}

	figure,
	.stage {
		position: absolute;
		inset: 0;
		margin: 0;
	}

	.stage {
		overflow: hidden;
		touch-action: none;
		user-select: none;
	}

	.photo {
		position: absolute;
		top: 50%;
		left: 50%;
		max-width: none;
		border-radius: var(--radius-lg);
		background-size: 100% 100%;
		cursor: zoom-in;
		-webkit-touch-callout: none;
	}

	.photo.zoomed {
		border-radius: 0;
		cursor: grab;
	}

	.photo.grabbing {
		cursor: grabbing;
	}

	.toolbar,
	.caption,
	.sides {
		position: absolute;
		pointer-events: none;
	}

	.toolbar {
		inset-inline: 0;
		top: 0;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem;
		background: linear-gradient(rgb(0 0 0 / 0.55), transparent);
	}

	.caption {
		inset-inline: 0;
		bottom: 0;
		padding: 2.5rem 1.25rem 1rem;
		text-align: center;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.7));
	}

	.caption span {
		display: block;
		max-width: 42rem;
		margin-inline: auto;
	}

	.sides {
		inset-inline: 0.75rem;
		top: 50%;
		translate: 0 -50%;
		display: none;
		justify-content: space-between;
	}

	.control {
		pointer-events: auto;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 9999px;
		background: rgb(255 255 255 / 0.1);
		color: white;
		font-size: 1.25rem;
		backdrop-filter: blur(8px);
		transition: background-color 150ms;
	}

	.control:hover {
		background: rgb(255 255 255 / 0.2);
	}

	.end {
		margin-left: auto;
	}

	@media (width >= 40rem) {
		.sides {
			display: flex;
		}

		.narrow {
			display: none;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.lightbox[open],
		.lightbox[open]::backdrop {
			animation: lightbox-in 200ms ease-out;
		}

		.photo.smooth {
			transition:
				width 220ms ease-out,
				height 220ms ease-out,
				translate 220ms ease-out,
				border-radius 220ms ease-out;
		}
	}

	@keyframes lightbox-in {
		from {
			opacity: 0;
		}
	}
</style>
