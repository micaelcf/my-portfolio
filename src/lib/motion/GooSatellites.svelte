<!--
	Goo satellites for GooPortrait (loaded as a separate chunk after idle). An SVG box 1.6× the
	portrait stage, centred on it: a backing disc behind the photo plus satellites that chase the
	pointer and merge with the disc through a bounded goo filter. Never mounted under reduced motion.
-->
<script lang="ts">
	import { visibleLoop } from './loop.ts';
	import { finePointerQuery } from './preferences.ts';

	interface Props {
		/** The portrait stage the satellites orbit. */
		stage: HTMLElement;
	}

	let { stage }: Props = $props();

	const filterId = $props.id();

	/** Stage occupies the central 1/1.6 of the box, so the portrait radius is 50 / 1.6 units. */
	const CORE = 50 / 1.6;
	const REACH = 44;

	const COUNT = 5;

	function initial(n: number) {
		return Array.from({ length: n }, (_, i) => {
			const a = (i / n) * Math.PI * 2;
			return {
				x: 50 + Math.cos(a) * (CORE + 4),
				y: 50 + Math.sin(a) * (CORE + 4),
				r: 4 + (i % 3) * 1.6,
				ease: 0.05 + (i % 4) * 0.025,
				phase: a
			};
		});
	}

	const satellites = $state(initial(COUNT));

	$effect(() => {
		const follow = finePointerQuery.current;
		const pointer = { x: 50, y: 50, active: false };

		const onPointer = (event: PointerEvent) => {
			const rect = stage.getBoundingClientRect();
			// Map client coordinates into the 1.6× box (stage centre = 50).
			pointer.x = 50 + ((event.clientX - rect.left) / rect.width - 0.5) * (100 / 1.6);
			pointer.y = 50 + ((event.clientY - rect.top) / rect.height - 0.5) * (100 / 1.6);
			pointer.active = Math.hypot(pointer.x - 50, pointer.y - 50) < 160;
		};
		const onLeave = () => (pointer.active = false);

		if (follow) {
			window.addEventListener('pointermove', onPointer, { passive: true });
			document.documentElement.addEventListener('pointerleave', onLeave);
		}

		const stop = visibleLoop(stage, (now, delta) => {
			const k = delta / 16;
			for (const s of satellites) {
				const orbit = now * 0.0004 + s.phase;
				let tx = 50 + Math.cos(orbit) * (CORE + 6);
				let ty = 50 + Math.sin(orbit) * (CORE + 6);
				if (pointer.active) {
					// Lean toward the pointer, clamped inside the box so the filter area stays bounded.
					const dx = pointer.x - 50;
					const dy = pointer.y - 50;
					const d = Math.hypot(dx, dy) || 1;
					const reach = Math.min(d, REACH - s.r);
					tx = 50 + (dx / d) * reach + Math.cos(orbit) * 4;
					ty = 50 + (dy / d) * reach + Math.sin(orbit) * 4;
				}
				s.x += (tx - s.x) * Math.min(1, s.ease * k);
				s.y += (ty - s.y) * Math.min(1, s.ease * k);
			}
		});

		return () => {
			stop();
			if (follow) {
				window.removeEventListener('pointermove', onPointer);
				document.documentElement.removeEventListener('pointerleave', onLeave);
			}
		};
	});
</script>

<svg class="satellites" viewBox="0 0 100 100" aria-hidden="true">
	<defs>
		<filter id={filterId} x="0" y="0" width="100%" height="100%">
			<!-- input defaults to SourceGraphic (first primitive); omitted so wuchale does not extract it -->
			<feGaussianBlur stdDeviation="2.4" />
			<feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" />
		</filter>
	</defs>
	<g filter="url(#{filterId})" fill="var(--accent)">
		<circle cx="50" cy="50" r={CORE - 1} />
		{#each satellites as s, i (i)}
			<circle cx={s.x} cy={s.y} r={s.r} />
		{/each}
	</g>
</svg>

<style>
	.satellites {
		position: absolute;
		inset: -30%;
		width: 160%;
		height: 160%;
		overflow: hidden;
		pointer-events: none;
		opacity: var(--goo-opacity);
	}
</style>
