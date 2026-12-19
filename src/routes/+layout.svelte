<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { dev } from '$app/env';
	import { inject } from '@vercel/analytics';
	import { injectSpeedInsights } from '@vercel/speed-insights';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** The owner's backoffice traffic is not audience signal (Q18): drop it before it is sent. */
	function publicOnly<T extends { url: string }>(event: T): T | null {
		return new URL(event.url).pathname.startsWith('/admin') ? null : event;
	}

	// Defines `window.va` (which `track()` calls) and loads both cookieless scripts once.
	// Not the `/sveltekit` entry points: they import `$app/stores`, removed in Kit 3.
	onMount(() => {
		inject({
			mode: dev ? 'development' : 'production',
			framework: 'sveltekit',
			beforeSend: publicOnly
		});
		injectSpeedInsights({ framework: 'sveltekit', beforeSend: publicOnly });
	});
</script>

<svelte:head>
	<!-- SVG for current browsers, the ICO (16/32/48) for the rest, the touch icon for home screens. -->
	<link rel="icon" href="/favicon.ico" sizes="48x48" />
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
</svelte:head>

{@render children()}
