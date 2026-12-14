<!-- Ink cursor on/off (RF-007). Shown only for a fine pointer, where the cursor can exist. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cursorEnabled, setCursorEnabled } from '#lib/motion/cursor.ts';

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
	class="hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg pointer-fine:inline-flex pointer-fine:motion-reduce:hidden"
	aria-pressed={enabled}
	onclick={toggle}
>
	<span class={['size-2 rounded-full', enabled ? 'bg-accent' : 'bg-border']} aria-hidden="true"
	></span>
	Ink cursor
</button>
