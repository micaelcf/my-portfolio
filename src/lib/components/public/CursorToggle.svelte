<!--
	Blob cursor on/off (RF-007), an icon button in the header: filled accent cursor while on. Shown
	only for a fine pointer without reduced motion, where the cursor can exist.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cursorEnabled, setCursorEnabled } from '#lib/motion/cursor.ts';
	import CursorFillIcon from '~icons/mingcute/cursor-fill';
	import CursorIcon from '~icons/mingcute/cursor-line';

	let enabled = $state(true);

	// SSR cannot read the stored preference; pick it up once mounted.
	onMount(() => {
		enabled = cursorEnabled();
	});

	function toggle() {
		enabled = !enabled;
		setCursorEnabled(enabled);
	}
</script>

<button
	type="button"
	class="hidden size-10 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg pointer-fine:inline-flex pointer-fine:motion-reduce:hidden"
	aria-label="Blob cursor"
	title="Blob cursor"
	aria-pressed={enabled}
	onclick={toggle}
>
	{#if enabled}
		<CursorFillIcon aria-hidden="true" class="size-5 text-accent" />
	{:else}
		<CursorIcon aria-hidden="true" class="size-5" />
	{/if}
</button>
