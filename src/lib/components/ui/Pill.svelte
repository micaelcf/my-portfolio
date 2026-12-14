<!-- Rounded status pill (e.g. availability), with an optional pulsing dot. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLSpanElement> {
		tone?: 'neutral' | 'accent';
		/** Leading status dot; pulses unless reduced motion is requested. */
		dot?: boolean;
		children: Snippet;
	}

	let { tone = 'neutral', dot = false, class: className, children, ...rest }: Props = $props();
</script>

<span
	class={[
		'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium',
		tone === 'accent'
			? 'border-accent/40 bg-accent/10 text-fg'
			: 'border-border bg-surface text-muted',
		className
	]}
	{...rest}
>
	{#if dot}
		<span class="dot relative inline-flex size-2" aria-hidden="true">
			<span class="pulse absolute inset-0 rounded-full bg-accent"></span>
			<span class="relative inline-flex size-2 rounded-full bg-accent"></span>
		</span>
	{/if}
	{@render children()}
</span>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.pulse {
			animation: pulse 2s cubic-bezier(0, 0, 0.2, 1) infinite;
		}
	}

	@keyframes pulse {
		75%,
		100% {
			transform: scale(2.2);
			opacity: 0;
		}
	}
</style>
