<!--
	Subtle letter spring: letters near the pointer lean away and spring back. The wrapper carries
	the accessible name (`aria-label`); per-letter spans are `aria-hidden`. Letters render fully
	visible from the server and are never faded. Active only with `(pointer: fine)` and no
	reduced-motion preference.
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
	const RADIUS_EM = 2.2;
	/** Maximum displacement, in multiples of the font size: small enough to keep the word legible. */
	const PUSH_EM = 0.12;

	const words = $derived(text.split(/(\s+)/).filter((part) => part.length > 0));

	let root = $state<HTMLElement>();

	$effect(() => {
		if (!root || paused || !finePointerQuery.current || reducedMotionQuery.current) return;
		const el = root;
		const letters = Array.from(el.querySelectorAll<HTMLElement>('[data-letter]'));
		let centers: { x: number; y: number }[] = [];
		let fontSize = 16;
		let pointer = { x: 0, y: 0 };
		let frame = 0;
		let dirty = true;

		const measure = () => {
			fontSize = Number.parseFloat(getComputedStyle(el).fontSize) || 16;
			centers = letters.map((letter) => {
				const rect = letter.getBoundingClientRect();
				return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
			});
			dirty = false;
		};

		const apply = () => {
			frame = 0;
			if (dirty) measure();
			const radius = RADIUS_EM * fontSize;
			const push = PUSH_EM * fontSize;
			letters.forEach((letter, i) => {
				const dx = centers[i].x - pointer.x;
				const dy = centers[i].y - pointer.y;
				const distance = Math.hypot(dx, dy);
				if (distance >= radius) {
					letter.style.transform = '';
					return;
				}
				const force = (1 - distance / radius) ** 2;
				const nx = distance ? dx / distance : 0;
				const ny = distance ? dy / distance : -1;
				letter.style.transform = `translate(${(nx * push * force).toFixed(2)}px, ${(ny * push * force).toFixed(2)}px) rotate(${(nx * 6 * force).toFixed(2)}deg)`;
			});
		};

		const onMove = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
			pointer = { x: event.clientX, y: event.clientY };
			if (!frame) frame = requestAnimationFrame(apply);
		};
		const invalidate = () => (dirty = true);

		window.addEventListener('pointermove', onMove, { passive: true });
		window.addEventListener('scroll', invalidate, { passive: true, capture: true });
		window.addEventListener('resize', invalidate, { passive: true });

		return () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('scroll', invalidate, { capture: true });
			window.removeEventListener('resize', invalidate);
			if (frame) cancelAnimationFrame(frame);
			for (const letter of letters) letter.style.transform = '';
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

	@media (prefers-reduced-motion: no-preference) {
		.letter {
			transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
		}
	}
</style>
