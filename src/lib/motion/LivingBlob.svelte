<!--
	A living blob frame: an accent-tinted backdrop and a softer outer membrane behind the content,
	a thin rim over it, and an `objectBoundingBox` clip path the content applies to itself (the
	snippet receives the `clip-path` value). The server renders the static blob, so the content
	(the portrait <img>, the LCP element) paints at once, clipped, with no layout shift. After idle
	the physics chunk takes over the paths: breathing, pointer bulge/drag/press (fine pointer), tap
	jiggle (touch), and slosh when whatever carries it reports its own motion (`BlobFlowEvent`).
	The stage is a goo target (`data-goo="blob"`): the site cursor's liquid bridges to the photo's
	rim and flows behind it, and the rim thickens into solid accent as it attaches (`--goo`), so the
	bridge grows out of the rim instead of a dark seam. `settled` eases it into a calm circle and
	stops reacting; `still` renders that calm circle and never loads the physics.
	Reduced motion: the static blob (a circle while settled), no rAF.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import type { LivingBlob } from './living-blob.ts';
	import { whenIdle } from '#lib/components/public/idle.ts';
	import { CALM_PATH, REST_MEMBRANE_PATH, REST_PATH } from './blob.ts';
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		/** The framed content; apply `clip` as its CSS `clip-path` to cut it to the blob. */
		children: Snippet<[clip: string]>;
		/** Settle into a still circle that ignores the pointer (e.g. while docked). */
		settled?: boolean;
		/** Always the calm circle, no physics (a static copy, e.g. the docked avatar). */
		still?: boolean;
		class?: string;
	}

	let { children, settled = false, still = false, class: className }: Props = $props();

	const id = $props.id();
	const clipId = `${id}-clip`;
	const fillId = `${id}-fill`;

	let stage = $state<HTMLElement>();
	let clipShape = $state<SVGPathElement>();
	let backdrop = $state<SVGPathElement>();
	let rim = $state<SVGPathElement>();
	let membrane = $state<SVGPathElement>();
	let engine: LivingBlob | undefined;

	const staticSettled = $derived(still || (reducedMotionQuery.current && settled));
	const staticShape = $derived(staticSettled ? CALM_PATH : REST_PATH);
	const staticMembrane = $derived(staticSettled ? CALM_PATH : REST_MEMBRANE_PATH);

	$effect(() => {
		if (
			still ||
			reducedMotionQuery.current ||
			!stage ||
			!clipShape ||
			!backdrop ||
			!rim ||
			!membrane
		) {
			return;
		}
		const elements = { stage, shapes: [clipShape, backdrop, rim], membrane };
		const finePointer = finePointerQuery.current;
		let cancelled = false;
		const cancel = whenIdle(() => {
			void import('./living-blob.ts').then((module) => {
				if (cancelled) return;
				engine = module.startLivingBlob(elements, { settled: untrack(() => settled), finePointer });
			});
		});
		return () => {
			cancelled = true;
			cancel();
			engine?.stop();
			engine = undefined;
			// Hand the paths back to the static shape the markup holds.
			const shape = untrack(() => staticShape);
			for (const path of elements.shapes) path.setAttribute('d', shape);
			elements.membrane.setAttribute(
				'd',
				untrack(() => staticMembrane)
			);
		};
	});

	$effect(() => {
		// Read before the optional call so the effect tracks `settled` even before the engine loads.
		const calm = settled;
		engine?.setSettled(calm);
	});
</script>

<div class={['living-blob', className]} bind:this={stage} data-goo="blob">
	<svg class="layer back" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
		<defs>
			<clipPath id={clipId} clipPathUnits="objectBoundingBox">
				<path bind:this={clipShape} d={staticShape} />
			</clipPath>
			<radialGradient id={fillId} cx="0.32" cy="0.26" r="0.85">
				<stop class="stop-glow" offset="0" />
				<stop class="stop-base" offset="1" />
			</radialGradient>
		</defs>
		<path class="membrane" bind:this={membrane} d={staticMembrane} />
		<path class="backdrop" bind:this={backdrop} d={staticShape} fill={`url(#${fillId})`} />
	</svg>
	{@render children(`url(#${clipId})`)}
	<svg class="layer" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
		<path class="rim" bind:this={rim} d={staticShape} vector-effect="non-scaling-stroke" />
	</svg>
</div>

<style>
	.living-blob {
		position: relative;
		display: inline-block;
		max-width: 100%;
		vertical-align: top;
		isolation: isolate;
	}

	.layer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}

	.back {
		z-index: -1;
	}

	.membrane {
		fill: var(--accent);
		fill-opacity: calc(var(--goo-opacity) * 0.25);
		stroke: var(--accent);
		stroke-opacity: calc(var(--goo-opacity) * 0.5);
		stroke-width: 0.003;
	}

	.stop-glow {
		stop-color: color-mix(in srgb, var(--accent) 55%, var(--surface-2));
	}

	.stop-base {
		stop-color: color-mix(in srgb, var(--accent-2) 30%, var(--surface));
	}

	.rim {
		fill: none;
		stroke: color-mix(in srgb, var(--accent) calc(45% + var(--goo, 0) * 55%), transparent);
		stroke-width: calc(1.5px + var(--goo, 0) * 2.5px);
	}
</style>
