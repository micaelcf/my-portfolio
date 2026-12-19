<!--
	Letter spring: letters near the pointer are shoved away (far enough to clear the blob cursor's
	head), tilt, and bounce back on their own springs when it leaves. The wrapper carries the
	accessible name (`aria-label`); per-letter spans are `aria-hidden`. Letters render fully visible
	from the server and are never faded. Active only with `(pointer: fine)` and no reduced-motion
	preference.
-->
<script lang="ts">
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		text: string;
		/** Accessible name; defaults to `text`. */
		label?: string;
		/** Heading level, or `span` (rendered with `role="img"` so the label is announced). */
		as?: 'h1' | 'h2' | 'h3' | 'h4' | 'span';
		/** Pause the effect (e.g. while the portrait dock is mid-transition). */
		paused?: boolean;
		class?: string;
	}

	let { text, label, as = 'h1', paused = false, class: className }: Props = $props();

	/** Radius of influence, in multiples of the font size. */
	const RADIUS_EM = 2.4;
	/** Displacement under the pointer, in multiples of the font size. */
	const PUSH_EM = 0.75;
	/** Tilt under the pointer (deg). */
	const TILT = 24;
	/** Letter spring (s⁻²) and damping (s⁻¹): ≈2.3 Hz, damping ratio ≈0.4, a couple of bounces. */
	const STIFFNESS = 210;
	const DAMPING = 11.5;
	/** Below these (px, px/s) a letter is at rest. */
	const REST = 0.05;
	const REST_SPEED = 0.5;

	const words = $derived(text.split(/(\s+)/).filter((part) => part.length > 0));

	let root = $state<HTMLElement>();

	$effect(() => {
		if (!root || paused || !finePointerQuery.current || reducedMotionQuery.current) return;
		const el = root;
		// Per letter: rest centre (viewport px, without our own offset) and the spring's state.
		const letters = Array.from(el.querySelectorAll<HTMLElement>('[data-letter]')).map((span) => ({
			span,
			cx: 0,
			cy: 0,
			x: 0,
			y: 0,
			r: 0,
			vx: 0,
			vy: 0,
			vr: 0
		}));
		let fontSize = 16;
		let pointer: { x: number; y: number } | null = null;
		let frame = 0;
		let last = 0;

		// Read live at the start of every frame, before any write: text around the letters can move
		// them without a resize or a scroll (a locale switch re-wraps the hero greeting), so a cached
		// rest centre would answer the pointer where a letter used to be.
		const measure = () => {
			fontSize = Number.parseFloat(getComputedStyle(el).fontSize) || 16;
			for (const letter of letters) {
				// A rotation keeps the box centre, so the rest centre is the box centre minus our offset.
				const rect = letter.span.getBoundingClientRect();
				letter.cx = rect.left + rect.width / 2 - letter.x;
				letter.cy = rect.top + rect.height / 2 - letter.y;
			}
		};

		const tick = (now: number) => {
			frame = 0;
			measure();
			const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
			last = now;
			const radius = RADIUS_EM * fontSize;
			const push = PUSH_EM * fontSize;
			let moving = false;
			for (const letter of letters) {
				let tx = 0;
				let ty = 0;
				let tr = 0;
				if (pointer) {
					const dx = letter.cx - pointer.x;
					const dy = letter.cy - pointer.y;
					const distance = Math.hypot(dx, dy);
					if (distance < radius) {
						const force = (1 - distance / radius) ** 1.6;
						const nx = distance > 0.5 ? dx / distance : 0;
						const ny = distance > 0.5 ? dy / distance : -1;
						tx = nx * push * force;
						ty = ny * push * force;
						tr = nx * TILT * force;
					}
				}
				letter.vx += ((tx - letter.x) * STIFFNESS - letter.vx * DAMPING) * dt;
				letter.vy += ((ty - letter.y) * STIFFNESS - letter.vy * DAMPING) * dt;
				letter.vr += ((tr - letter.r) * STIFFNESS - letter.vr * DAMPING) * dt;
				letter.x += letter.vx * dt;
				letter.y += letter.vy * dt;
				letter.r += letter.vr * dt;
				const resting =
					Math.abs(tx - letter.x) < REST &&
					Math.abs(ty - letter.y) < REST &&
					Math.abs(tr - letter.r) < REST &&
					Math.hypot(letter.vx, letter.vy, letter.vr) < REST_SPEED;
				if (resting) {
					letter.x = tx;
					letter.y = ty;
					letter.r = tr;
					letter.vx = letter.vy = letter.vr = 0;
				} else moving = true;
				letter.span.style.transform =
					letter.x === 0 && letter.y === 0 && letter.r === 0
						? ''
						: `translate(${letter.x.toFixed(2)}px, ${letter.y.toFixed(2)}px) rotate(${letter.r.toFixed(2)}deg)`;
			}
			if (moving) frame = requestAnimationFrame(tick);
		};

		const wake = () => {
			if (frame) return;
			last = performance.now();
			frame = requestAnimationFrame(tick);
		};
		const onMove = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
			pointer = { x: event.clientX, y: event.clientY };
			wake();
		};
		const onLeave = (event: PointerEvent) => {
			if (event.relatedTarget) return;
			pointer = null;
			wake();
		};
		window.addEventListener('pointermove', onMove, { passive: true });
		document.addEventListener('pointerout', onLeave);
		// The letters move under a still pointer: re-run the springs against their new places.
		window.addEventListener('scroll', wake, { passive: true, capture: true });
		window.addEventListener('resize', wake, { passive: true });

		return () => {
			window.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerout', onLeave);
			window.removeEventListener('scroll', wake, { capture: true });
			window.removeEventListener('resize', wake);
			if (frame) cancelAnimationFrame(frame);
			for (const { span } of letters) span.style.transform = '';
		};
	});
</script>

<svelte:element
	this={as}
	bind:this={root}
	class={['letter-spring', className]}
	aria-label={label ?? text}
	role={as === 'span' ? 'img' : undefined}
>
	{#each words as word, w (w)}
		{#if /^\s+$/.test(word)}
			{' '}
		{:else}
			<span class="word">
				{#each [...word] as char, c (c)}
					<span class="letter" data-letter aria-hidden="true">{char}</span>
				{/each}
			</span>
		{/if}
	{/each}
</svelte:element>

<style>
	.word {
		display: inline-block;
		white-space: nowrap;
	}

	.letter {
		display: inline-block;
	}
</style>
