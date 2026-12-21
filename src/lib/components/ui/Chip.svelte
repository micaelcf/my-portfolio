<!--
	Small monospace tag for skills, stacks and metadata. Every chip is a goo target (`data-goo`): the
	site blob cursor's liquid reaches for it and flows behind it, and on hover the tag turns into that
	liquid: as the goo attaches its border turns accent (`--goo`, the mass the bridge grows from), and
	under the pointer the accent floods in from that border to fill it (ink text), so the two read as
	one drop. On a card that is itself a goo target the chip under or near the pointer wins over the
	card's border. With no blob cursor (touch, cursor off) the hover is its own: an accent fill sweeps
	in from the left and the tag lifts on a spring with an accent rim and glow. Reduced motion:
	colours only. On a project card the chips stay above the card's stretched link, keep this hover
	and pass their clicks on to the case study (ProjectCard).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLSpanElement> {
		children: Snippet;
	}

	let { class: className, children, ...rest }: Props = $props();
</script>

<span
	class={[
		'chip inline-flex items-center rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs text-muted',
		className
	]}
	data-goo=""
	{...rest}
>
	{@render children()}
</span>

<style>
	.chip {
		/* Its own attach strength only: a card it sits on publishes `--goo` too (the tracker's inline
		   value on the chip still wins). */
		--goo: 0;
		position: relative;
		isolation: isolate;
		overflow: hidden;
		cursor: default;
		transition:
			color 0.2s,
			border-color 0.2s;
	}

	.chip::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		transform: scaleX(0);
		transform-origin: left;
	}

	.chip:hover {
		border-color: color-mix(in srgb, var(--accent) 65%, transparent);
		color: var(--fg);
	}

	.chip:hover::before {
		transform: scaleX(1);
	}

	@media (prefers-reduced-motion: no-preference) {
		.chip {
			transition:
				color 0.2s,
				border-color 0.2s,
				translate 0.45s cubic-bezier(0.34, 1.56, 0.64, 1),
				box-shadow 0.3s;
		}

		.chip::before {
			transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
		}

		.chip:hover {
			translate: 0 -3px;
			box-shadow: 0 8px 20px -10px color-mix(in srgb, var(--accent) 70%, transparent);
		}
	}

	/* With the blob cursor the chip stays put (the goo hugs its live box) and becomes the liquid. */
	:global(html[data-blob-cursor]) .chip {
		border-color: color-mix(in srgb, var(--accent) calc(var(--goo, 0) * 100%), var(--border));
		box-shadow: inset 0 0 0 0 var(--accent);
		transition:
			color 0.2s 0.05s,
			box-shadow 0.3s cubic-bezier(0.22, 1, 0.36, 1);
	}

	:global(html[data-blob-cursor]) .chip::before {
		display: none;
	}

	:global(html[data-blob-cursor]) .chip:hover {
		translate: none;
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1.5em var(--accent);
		color: var(--on-accent);
	}
</style>
