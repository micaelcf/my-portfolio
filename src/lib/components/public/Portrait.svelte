<!--
	The profile portrait inside a living blob (LivingBlob), or a monogram on the blob backdrop when
	the profile has no avatar (RF-056). Fills its box; `settled` turns it into a still circle
	(docked). `docked` is the static copy that waits in the dock slot: the calm circle, no physics,
	decorative (the name is next to it), loaded lazily. The photo is a transparent cutout: the blob
	backdrop shows through around it.
-->
<script lang="ts">
	import type { ResolvedMedia } from '#lib/content/view-models.ts';
	import LivingBlob from '#lib/motion/LivingBlob.svelte';

	interface Props {
		portrait: ResolvedMedia | null;
		name: string;
		/** `sizes` for the srcset: the largest box the portrait occupies. */
		sizes: string;
		settled?: boolean;
		docked?: boolean;
	}

	let { portrait, name, sizes, settled = false, docked = false }: Props = $props();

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
	{#if docked}
		<LivingBlob still>
			{#snippet children(clip)}
				{#if portrait}
					<img
						class="photo"
						style:clip-path={clip}
						src={portrait.fallback}
						srcset={portrait.srcset.webp || undefined}
						{sizes}
						width={portrait.width}
						height={portrait.height}
						alt=""
						loading="lazy"
						decoding="async"
					/>
				{:else}
					<div class="monogram" aria-hidden="true">
						<svg viewBox="0 0 100 100">
							<text x="50" y="50" dy="0.35em" text-anchor="middle">{initials}</text>
						</svg>
					</div>
				{/if}
			{/snippet}
		</LivingBlob>
	{:else}
		<LivingBlob {settled}>
			{#snippet children(clip)}
				{#if portrait}
					<img
						class="photo"
						style:clip-path={clip}
						src={portrait.fallback}
						srcset={portrait.srcset.webp || undefined}
						{sizes}
						width={portrait.width}
						height={portrait.height}
						alt={`Portrait of ${name}`}
						fetchpriority="high"
						loading="eager"
						decoding="async"
					/>
				{:else}
					<div class="monogram" role="img" aria-label={`Portrait of ${name}`}>
						<svg viewBox="0 0 100 100" aria-hidden="true">
							<text x="50" y="50" dy="0.35em" text-anchor="middle">{initials}</text>
						</svg>
					</div>
				{/if}
			{/snippet}
		</LivingBlob>
	{/if}
</div>

<style>
	.portrait,
	.portrait :global(.living-blob) {
		display: block;
		width: 100%;
		height: 100%;
	}

	.photo {
		display: block;
		width: 100%;
		height: 100%;
		aspect-ratio: 1;
		/* The portrait is a transparent cutout whose hair touches the image top: keep the whole bust
		   inside the blob (headroom on top, shoulders sinking into the bottom edge). The clip-path
		   still uses the border box, so the blob outline is unchanged. */
		box-sizing: border-box;
		padding-top: 8%;
		object-fit: contain;
		object-position: 50% 100%;
	}

	.monogram {
		width: 100%;
		height: 100%;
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
</style>
