<!--
	Mounts the site blob cursor. Its three.js chunk is fetched only once the cursor can show (fine
	pointer, no reduced motion, preference on), the page is idle, and then the pointer moves: the
	cursor only appears on a move anyway, and its WebGL setup then never lands under a click on a
	page the visitor has not touched yet. Turning it on later (the header toggle, a media change)
	waits for the next move the same way; once loaded it stays, and SiteBlobCursor hides itself.
	Used by the public layout and by the root error page, which renders outside that layout.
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
		const load = () => {
			void import('#lib/motion/SiteBlobCursor.svelte').then((module) => {
				if (!cancelled) Cursor = module.default;
			});
		};
		const cancelIdle = whenIdle(() => {
			window.addEventListener('pointermove', load, { once: true, passive: true });
		});
		return () => {
			cancelled = true;
			cancelIdle();
			window.removeEventListener('pointermove', load);
		};
	});
</script>

{#if Cursor}
	<Cursor {pathname} />
{/if}
