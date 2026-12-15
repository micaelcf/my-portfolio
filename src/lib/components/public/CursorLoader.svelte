<!--
	Mounts the site blob cursor. Its three.js chunk is fetched (after idle) only once the cursor can
	show: fine pointer, no reduced motion, preference on. Turning it on later (the header toggle, a
	media change) loads it then; once loaded it stays, and SiteBlobCursor hides itself. Used by the
	public layout and by the root error page, which renders outside that layout.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import { whenIdle } from '#lib/components/public/idle.ts';
	import { cursorPreference } from '#lib/motion/cursor.ts';
	import { finePointerQuery, reducedMotionQuery } from '#lib/motion/preferences.ts';

	let { pathname }: { pathname: string } = $props();

	let Cursor = $state<Component<{ pathname: string }>>();

	$effect(() => {
		if (
			Cursor ||
			!cursorPreference.current ||
			!finePointerQuery.current ||
			reducedMotionQuery.current
		) {
			return;
		}
		let cancelled = false;
		const cancel = whenIdle(() => {
			void import('#lib/motion/SiteBlobCursor.svelte').then((module) => {
				if (!cancelled) Cursor = module.default;
			});
		});
		return () => {
			cancelled = true;
			cancel();
		};
	});
</script>

{#if Cursor}
	<Cursor {pathname} />
{/if}
