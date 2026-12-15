<!--
	The error status as liquid digits: each digit IS a blob, a thick round stroke along its
	centreline drawn through an SVG goo filter with droplets drifting through the row and merging
	into the glyphs. After idle, `goo-digits.ts` makes it live: the strokes breathe, reach for a near
	pointer and splash on press, and the digits become a goo target the site blob cursor bridges
	into. The server renders the still digits; reduced motion keeps them still. Decorative: the
	page's heading and text carry the meaning.
-->
<script lang="ts">
	import type { GooDigits } from '#lib/motion/goo-digits.ts';
	import {
		DROPLET_COUNT,
		HEIGHT,
		PAD,
		STROKE,
		layoutDigits,
		polylinePath,
		viewWidth
	} from '#lib/motion/goo-digits.ts';
	import { reducedMotionQuery } from '#lib/motion/preferences.ts';
	import { whenIdle } from './idle.ts';

	let { status }: { status: number } = $props();

	const id = $props.id();
	const filterId = `${id}-goo`;
	const text = $derived(String(status));
	const lines = $derived(layoutDigits(text).map((line) => line.flat()));
	const width = $derived(viewWidth(text.length));
	const droplets = Array.from({ length: DROPLET_COUNT }, (_, i) => i);

	let svg = $state<SVGSVGElement>();
	const paths: SVGPathElement[] = $state([]);
	const circles: SVGCircleElement[] = $state([]);

	$effect(() => {
		if (!svg || reducedMotionQuery.current) return;
		const elements = { svg, paths, droplets: circles };
		const digits = text;
		let engine: GooDigits | undefined;
		let cancelled = false;
		const cancel = whenIdle(() => {
			void import('#lib/motion/goo-digits.ts').then((module) => {
				if (!cancelled) engine = module.startGooDigits(digits, elements);
			});
		});
		return () => {
			cancelled = true;
			cancel();
			engine?.stop();
		};
	});
</script>

<svg
	bind:this={svg}
	class="goo-status"
	viewBox={`0 0 ${width} ${HEIGHT + PAD * 2}`}
	aria-hidden="true"
	data-goo-status
>
	<defs>
		<filter
			id={filterId}
			x="-20%"
			y="-20%"
			width="140%"
			height="140%"
			color-interpolation-filters="sRGB"
		>
			<feGaussianBlur stdDeviation="4.5" />
			<feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
		</filter>
	</defs>
	<g filter={`url(#${filterId})`}>
		{#each lines as line, i (i)}
			<path bind:this={paths[i]} d={polylinePath(line, 0, line.length)} stroke-width={STROKE} />
		{/each}
		{#each droplets as i (i)}
			<circle bind:this={circles[i]} r="0" />
		{/each}
	</g>
</svg>

<style>
	.goo-status {
		display: block;
		width: clamp(15rem, 58vw, 30rem);
		height: auto;
		overflow: visible;
		touch-action: manipulation;
	}

	path {
		fill: none;
		stroke: var(--accent);
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	circle {
		fill: var(--accent);
	}
</style>
