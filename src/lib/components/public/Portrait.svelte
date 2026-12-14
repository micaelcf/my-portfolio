<!--
	The profile portrait as a goo blob (GooPortrait), or a monogram blob when the profile has no
	avatar (RF-056). Fills its box; `settled` turns it into a still circle (docked).
-->
<script lang="ts">
	import type { ResolvedMedia } from '#lib/content/view-models.ts';
	import GooPortrait from '#lib/motion/GooPortrait.svelte';

	interface Props {
		portrait: ResolvedMedia | null;
		name: string;
		/** `sizes` for the srcset: the largest box the portrait occupies. */
		sizes: string;
		settled?: boolean;
	}

	let { portrait, name, sizes, settled = false }: Props = $props();

	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.map((word) => word[0])
			.slice(0, 2)
			.join('')
			.toUpperCase()
	);
</script>

<div class="portrait">
	{#if portrait}
		<GooPortrait
			src={portrait.fallback}
			srcset={portrait.srcset.webp || undefined}
			{sizes}
			width={portrait.width}
			height={portrait.height}
			alt={`Portrait of ${name}`}
			fetchpriority="high"
			{settled}
		/>
	{:else}
		<div class={['monogram', { settled }]} role="img" aria-label={`Portrait of ${name}`}>
			<svg viewBox="0 0 100 100" aria-hidden="true">
				<text x="50" y="50" dy="0.35em" text-anchor="middle">{initials}</text>
			</svg>
		</div>
	{/if}
</div>

<style>
	.portrait,
	.portrait :global(.goo-portrait) {
		display: block;
		width: 100%;
		height: 100%;
	}

	.portrait :global(img) {
		width: 100%;
		height: 100%;
		aspect-ratio: 1;
		object-fit: cover;
	}

	.monogram {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		background:
			radial-gradient(
				circle at 30% 25%,
				color-mix(in srgb, var(--accent) 55%, transparent),
				transparent 60%
			),
			linear-gradient(
				160deg,
				var(--surface-2),
				color-mix(in srgb, var(--accent-2) 30%, var(--surface))
			);
		box-shadow: 0 0 0 1px var(--border);
	}

	.monogram svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	.monogram text {
		fill: var(--fg);
		font-family: var(--font-sans);
		font-size: 34px;
		font-weight: 600;
		letter-spacing: -0.04em;
	}

	@media (prefers-reduced-motion: no-preference) {
		.monogram:not(.settled) {
			animation: wobble 9s ease-in-out infinite;
		}

		.monogram {
			transition: border-radius 0.6s ease;
		}
	}

	@keyframes wobble {
		0%,
		100% {
			border-radius: 50%;
		}
		33% {
			border-radius: 57% 43% 44% 56% / 48% 58% 42% 52%;
		}
		66% {
			border-radius: 45% 55% 56% 44% / 56% 44% 56% 44%;
		}
	}
</style>
