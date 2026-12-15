<!-- Responsive media-library image: AVIF/WebP sources over the WebP fallback, intrinsic size kept. -->
<script lang="ts">
	import type { ImageVM } from '#lib/content/view-models.ts';

	interface Props {
		image: ImageVM;
		sizes: string;
		/** Above-the-fold image (likely LCP): load eagerly with high priority. */
		eager?: boolean;
		class?: string;
	}

	let { image, sizes, eager = false, class: className }: Props = $props();
</script>

<picture>
	{#if image.srcset.avif}
		<source type="image/avif" srcset={image.srcset.avif} {sizes} />
	{/if}
	{#if image.srcset.webp}
		<source type="image/webp" srcset={image.srcset.webp} {sizes} />
	{/if}
	<img
		class={className}
		src={image.fallback}
		alt={image.alt}
		width={image.width}
		height={image.height}
		loading={eager ? 'eager' : 'lazy'}
		fetchpriority={eager ? 'high' : 'auto'}
		decoding="async"
	/>
</picture>
