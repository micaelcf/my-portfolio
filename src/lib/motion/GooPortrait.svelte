<!--
	Portrait inside a wobbling blob, with goo satellites that chase the pointer. The image renders
	at its intrinsic size, fully visible from the first paint (it is the likely LCP element): the
	wobble is a CSS border-radius animation and the satellites load as a separate chunk after idle.
	Reduced motion: a static circle, no satellites, no rAF.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import { reducedMotionQuery } from './preferences.ts';

	interface Props {
		src: string;
		srcset?: string;
		sizes?: string;
		width: number;
		height: number;
		alt: string;
		fetchpriority?: 'high' | 'low' | 'auto';
		/** Settle the blob into a still circle (e.g. while docked). */
		settled?: boolean;
		class?: string;
	}

	let {
		src,
		srcset,
		sizes,
		width,
		height,
		alt,
		fetchpriority = 'auto',
		settled = false,
		class: className
	}: Props = $props();

	let stage = $state<HTMLElement>();
	let Satellites = $state<Component<{ stage: HTMLElement }>>();

	$effect(() => {
		if (reducedMotionQuery.current || Satellites) return;
		let cancelled = false;
		const load = () => {
			void import('./GooSatellites.svelte').then((module) => {
				if (!cancelled) Satellites = module.default;
			});
		};
		if (typeof requestIdleCallback === 'function') {
			const idle = requestIdleCallback(load, { timeout: 2000 });
			return () => {
				cancelled = true;
				cancelIdleCallback(idle);
			};
		}
		const timer = setTimeout(load, 200);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	});
</script>

<div class={['goo-portrait', className]} bind:this={stage}>
	{#if Satellites && stage && !reducedMotionQuery.current && !settled}
		<Satellites {stage} />
	{/if}
	<img
		class={['blob', { settled }]}
		{src}
		{srcset}
		{sizes}
		{width}
		{height}
		{alt}
		{fetchpriority}
		loading="eager"
		decoding="async"
	/>
</div>

<style>
	.goo-portrait {
		position: relative;
		display: inline-block;
		max-width: 100%;
		vertical-align: top;
	}

	.blob {
		position: relative;
		display: block;
		max-width: 100%;
		height: auto;
		object-fit: cover;
		border-radius: 50%;
	}

	@media (prefers-reduced-motion: no-preference) {
		.blob:not(.settled) {
			animation: wobble 9s ease-in-out infinite;
		}

		.blob {
			transition: border-radius 0.6s ease;
		}
	}

	@keyframes wobble {
		0%,
		100% {
			border-radius: 50%;
		}
		25% {
			border-radius: 58% 42% 46% 54% / 46% 56% 44% 54%;
		}
		50% {
			border-radius: 44% 56% 54% 46% / 56% 44% 56% 44%;
		}
		75% {
			border-radius: 53% 47% 42% 58% / 44% 54% 46% 56%;
		}
	}
</style>
