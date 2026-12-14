<!--
	Bounded SVG goo field: blurred blobs merged by a colour-matrix threshold. Absolutely fills its
	nearest positioned ancestor and clips to it, so the filter never covers more than that box.
	Static under reduced motion; the rAF loop pauses while hidden or off-screen.
-->
<script lang="ts">
	import { visibleLoop } from './loop.ts';
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		/** Number of blobs. */
		count?: number;
		/** Blobs lean toward the pointer (`pointer: fine` only). */
		followPointer?: boolean;
		/** Drift speed multiplier. */
		speed?: number;
		class?: string;
	}

	let { count = 6, followPointer = false, speed = 1, class: className }: Props = $props();

	const filterId = $props.id();

	type Blob = { x: number; y: number; r: number; ax: number; ay: number; f: number; p: number };

	/** Deterministic layout so SSR and hydration agree. */
	function seed(n: number): Blob[] {
		return Array.from({ length: n }, (_, i) => {
			const a = (i / n) * Math.PI * 2;
			return {
				x: 50 + Math.cos(a) * 24,
				y: 50 + Math.sin(a) * 18,
				r: 9 + ((i * 7) % 5) * 2,
				ax: 6 + ((i * 3) % 4) * 2,
				ay: 5 + ((i * 5) % 3) * 2,
				f: 0.00025 + ((i * 11) % 7) * 0.00004,
				p: i * 1.7
			};
		});
	}

	const blobs = $derived(seed(count));
	let positions = $derived(blobs.map((b) => ({ x: b.x, y: b.y })));

	let svg: SVGSVGElement;

	$effect(() => {
		if (reducedMotionQuery.current) return;

		const base = blobs;
		const pull = { x: 50, y: 50, active: false };
		const follow = followPointer && finePointerQuery.current;

		const onPointer = (event: PointerEvent) => {
			const rect = svg.getBoundingClientRect();
			pull.x = ((event.clientX - rect.left) / rect.width) * 100;
			pull.y = ((event.clientY - rect.top) / rect.height) * 100;
			pull.active = pull.x >= -20 && pull.x <= 120 && pull.y >= -20 && pull.y <= 120;
		};
		if (follow) window.addEventListener('pointermove', onPointer, { passive: true });

		const stop = visibleLoop(svg, (now) => {
			const t = now * speed;
			positions = base.map((b, i) => {
				let x = b.x + Math.sin(t * b.f + b.p) * b.ax;
				let y = b.y + Math.cos(t * b.f * 1.3 + b.p) * b.ay;
				if (pull.active) {
					const k = 0.12 + (i % 3) * 0.06;
					x += (pull.x - x) * k;
					y += (pull.y - y) * k;
				}
				return { x, y };
			});
		});

		return () => {
			stop();
			if (follow) window.removeEventListener('pointermove', onPointer);
		};
	});
</script>

<div class={['goo', className]} aria-hidden="true">
	<svg bind:this={svg} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
		<defs>
			<filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
				<!-- input defaults to SourceGraphic (first primitive); omitted so wuchale does not extract it -->
				<feGaussianBlur stdDeviation="3" />
				<feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
			</filter>
		</defs>
		<g filter="url(#{filterId})">
			{#each blobs as blob, i (i)}
				<circle
					cx={positions[i].x}
					cy={positions[i].y}
					r={blob.r}
					fill={i % 2 ? 'var(--accent-2)' : 'var(--accent)'}
				/>
			{/each}
		</g>
	</svg>
</div>

<style>
	.goo {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		contain: strict;
		opacity: var(--goo-opacity);
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
