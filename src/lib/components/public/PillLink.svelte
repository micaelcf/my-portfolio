<!--
	Contact link as a rounded pill (résumé header, home contact block). It is a goo target
	(`data-goo`): the site blob cursor's liquid reaches for its pill and flows behind it, so the
	text stays readable over the liquid. Hover mirrors the toolkit chips: as the goo attaches the
	border turns accent (`--goo`), and under the pointer the accent floods in from that border with
	ink text, so pill and bridge read as one drop. With no blob cursor (touch, cursor off) an accent
	tint sweeps in from the left and the pill lifts on a spring. Reduced motion: colours only.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	interface Props extends HTMLAnchorAttributes {
		href: string;
		children: Snippet;
		/** `lg` for the headline email of the home contact block. */
		size?: 'sm' | 'lg';
	}

	let { class: className, children, size = 'sm', ...rest }: Props = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external and mailto links -->
<a
	class={[
		'pill-link inline-flex items-center rounded-full border border-border',
		size === 'lg'
			? 'gap-2 px-4 py-1.5 text-lg font-semibold tracking-tight text-accent sm:text-xl'
			: 'gap-1.5 px-3 py-1 text-sm text-fg',
		className
	]}
	data-goo=""
	{...rest}
>
	{@render children()}
</a>

<style>
	.pill-link {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		transition:
			color 0.2s,
			border-color 0.2s;
	}

	.pill-link::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		transform: scaleX(0);
		transform-origin: left;
	}

	.pill-link:hover {
		border-color: color-mix(in srgb, var(--accent) 65%, transparent);
		color: var(--fg);
	}

	.pill-link:hover::before {
		transform: scaleX(1);
	}

	@media (prefers-reduced-motion: no-preference) {
		.pill-link {
			transition:
				color 0.2s,
				border-color 0.2s,
				translate 0.45s cubic-bezier(0.34, 1.56, 0.64, 1),
				box-shadow 0.3s;
		}

		.pill-link::before {
			transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
		}

		.pill-link:hover {
			translate: 0 -2px;
			box-shadow: 0 8px 20px -10px color-mix(in srgb, var(--accent) 70%, transparent);
		}
	}

	/* With the blob cursor the pill stays put (the goo hugs its live box) and becomes the liquid. */
	:global(html[data-blob-cursor]) .pill-link {
		border-color: color-mix(in srgb, var(--accent) calc(var(--goo, 0) * 100%), var(--border));
		box-shadow: inset 0 0 0 0 var(--accent);
		transition:
			color 0.2s 0.05s,
			box-shadow 0.3s cubic-bezier(0.22, 1, 0.36, 1);
	}

	:global(html[data-blob-cursor]) .pill-link::before {
		display: none;
	}

	:global(html[data-blob-cursor]) .pill-link:hover {
		translate: none;
		border-color: var(--accent);
		box-shadow: inset 0 0 0 2em var(--accent);
		color: var(--on-accent);
	}

	/* Accent-tinted icons would vanish into the flood: they take the ink text colour with it. */
	:global(html[data-blob-cursor]) .pill-link:hover :global(svg) {
		color: inherit;
	}
</style>
