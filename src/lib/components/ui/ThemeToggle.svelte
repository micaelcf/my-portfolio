<!--
	Dark/light toggle. Flips `<html data-theme>`, persists `localStorage.theme`, sends `theme_toggle`.
	The no-flash script in app.html applies the stored theme before first paint; the icon follows
	`data-theme` through CSS, so it is correct before hydration too.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { track } from '#lib/analytics.ts';
	import MoonIcon from '~icons/mingcute/moon-line';
	import SunIcon from '~icons/mingcute/sun-line';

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
	<SunIcon aria-hidden="true" class="hidden size-5 dark:block" />
	<!-- Moon: shown in light theme (action = go dark) -->
	<MoonIcon aria-hidden="true" class="block size-5 dark:hidden" />
</button>
