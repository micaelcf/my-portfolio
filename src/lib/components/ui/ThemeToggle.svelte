<!--
	Dark/light toggle. Flips `<html data-theme>`, persists `localStorage.theme`, sends `theme_toggle`.
	The no-flash script in app.html applies the stored theme before first paint; the icon follows
	`data-theme` through CSS, so it is correct before hydration too.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { track } from '#lib/analytics.ts';

	type Theme = 'dark' | 'light';

	let { class: className }: { class?: string } = $props();

	let theme = $state<Theme>('dark');

	// SSR cannot know the stored theme; read what the no-flash script applied once mounted.
	onMount(() => {
		theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
	});

	function toggle() {
		const next: Theme = theme === 'dark' ? 'light' : 'dark';
		theme = next;
		document.documentElement.dataset.theme = next;
		try {
			localStorage.setItem('theme', next);
		} catch {
			// Storage unavailable: the theme still applies to this page.
		}
		track('theme_toggle', { theme: next });
	}
</script>

<button
	type="button"
	class={[
		'inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg',
		className
	]}
	aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
	onclick={toggle}
>
	<!-- Sun: shown in dark theme (action = go light) -->
	<svg
		class="hidden size-5 dark:block"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="4" />
		<path
			d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
		/>
	</svg>
	<!-- Moon: shown in light theme (action = go dark) -->
	<svg
		class="block size-5 dark:hidden"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
	</svg>
</button>
