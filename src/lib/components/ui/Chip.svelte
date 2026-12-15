<!--
	Small monospace tag for skills, stacks and metadata. `interactive` (the home toolkit) adds a hover
	of its own: an accent fill sweeps in from the left, the tag lifts on a spring with an accent rim
	and glow, and the site blob cursor swells over it (`data-blob-grow`). Reduced motion: colours only.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLSpanElement> {
		children: Snippet;
		interactive?: boolean;
	}

	let { class: className, children, interactive = false, ...rest }: Props = $props();
</script>

<span
	class={[
		'inline-flex items-center rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs text-muted',
		interactive && 'chip-interactive',
		className
	]}
	data-blob-grow={interactive ? '' : undefined}
	{...rest}
>
	{@render children()}
</span>

<style>
	.chip-interactive {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		transition:
			color 0.2s,
			border-color 0.2s;
	}

	.chip-interactive::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		transform: scaleX(0);
		transform-origin: left;
	}

	.chip-interactive:hover {
		border-color: color-mix(in srgb, var(--accent) 65%, transparent);
		color: var(--fg);
	}

	.chip-interactive:hover::before {
		transform: scaleX(1);
	}

	@media (prefers-reduced-motion: no-preference) {
		.chip-interactive {
			transition:
				color 0.2s,
				border-color 0.2s,
				translate 0.45s cubic-bezier(0.34, 1.56, 0.64, 1),
				box-shadow 0.3s;
		}

		.chip-interactive::before {
			transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
		}

		.chip-interactive:hover {
			translate: 0 -3px;
			box-shadow: 0 8px 20px -10px color-mix(in srgb, var(--accent) 70%, transparent);
		}
	}
</style>
