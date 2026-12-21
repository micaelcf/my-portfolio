<!--
	"What people say" carousel (home page and the testimonial editor preview): one card per quote,
	the neighbours scaled down at the sides, autoplay with a timer bar that pauses on hover, focus
	and drag. Cards share the tallest quote's height (`fit`), so no quote is clipped at any width.
-->
<script lang="ts">
	import type { TestimonialVM } from '#lib/content/view-models.ts';
	import Carousel from '#lib/components/ui/Carousel.svelte';
	import type { CarouselEntry } from '#lib/components/ui/carousel.ts';
	import { reveal } from '#lib/motion/reveal.ts';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import Picture from './Picture.svelte';

	let { items }: { items: TestimonialVM[] } = $props();

	let columnWidth = $state(0);

	const entries = $derived(items.map((_, id) => ({ id })));
	/** Neighbours peek out on wide columns; narrow ones keep the card wide and only hint the next. */
	const peek = $derived(columnWidth >= 560 ? Math.round(columnWidth * 0.12) : 16);

	/** Site tokens over the upstream theme, so the carousel follows the dark and light themes. */
	const theme = [
		'--carousel-tile: radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 55%), var(--surface)',
		'--carousel-tile-edge: var(--border)',
		'--carousel-tile-highlight: transparent',
		'--carousel-tile-shadow: none',
		'--carousel-ink: var(--accent)',
		'--carousel-muted: var(--muted)',
		'--carousel-faint: var(--border)',
		'--carousel-soft: var(--faint)',
		'--carousel-badge: var(--surface-2)',
		'--carousel-hover: brightness(1.06)',
		'--carousel-press: brightness(0.9)'
	].join('; ');

	function initialsOf(name: string): string {
		return name
			.split(/\s+/)
			.filter(Boolean)
			.map((word) => word[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}
</script>

{#snippet testimonial(_entry: CarouselEntry, index: number)}
	{@const vm = items[index]}
	<figure class="flex h-full flex-col gap-5 p-6 sm:p-7" data-testimonial>
		<span class="mark" aria-hidden="true"></span>
		<blockquote class="grid gap-3 text-base leading-relaxed text-pretty text-fg sm:text-lg">
			{#each vm.quote as paragraph, p (p)}
				<p>{paragraph}</p>
			{/each}
		</blockquote>
		{#if vm.translatedFrom === 'pt-BR'}
			<p class="font-mono text-xs text-faint" data-translated>Translated from Portuguese</p>
		{:else if vm.translatedFrom === 'en'}
			<p class="font-mono text-xs text-faint" data-translated>Translated from English</p>
		{/if}
		<figcaption class="mt-auto flex items-center gap-3 border-t border-border pt-4">
			{#if vm.avatar}
				<Picture
					image={vm.avatar}
					sizes="2.75rem"
					class="size-11 shrink-0 rounded-full border border-border object-cover"
				/>
			{:else}
				<span
					class="grid size-11 shrink-0 place-content-center rounded-full border border-border bg-surface-2 text-sm font-semibold tracking-tight text-accent"
					aria-hidden="true">{initialsOf(vm.author)}</span
				>
			{/if}
			<span class="grid min-w-0 gap-0.5">
				<span class="font-medium text-fg">{vm.author}</span>
				<span class="text-xs text-pretty text-muted">{vm.title}</span>
				<span class="text-xs text-faint">{vm.relation}</span>
			</span>
			{#if vm.url}
				<a
					href={vm.url}
					rel="external noopener noreferrer"
					target="_blank"
					aria-label={`${vm.author} on LinkedIn`}
					class="ml-auto grid size-9 shrink-0 place-content-center self-start rounded-full text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-accent"
					><LinkedinIcon aria-hidden="true" class="size-5" /></a
				>
			{/if}
		</figcaption>
	</figure>
{/snippet}

{#if items.length > 0}
	<div bind:clientWidth={columnWidth} data-testimonials use:reveal>
		<Carousel
			items={entries}
			card={testimonial}
			baseWidth="100%"
			effect="scale"
			frame={false}
			{peek}
			radius={16}
			indicator="bars"
			arrows
			autoplay
			autoplayDelay={7000}
			pauseOnHover
			loop
			draggable
			fit
			label="What people say"
			style={theme}
		/>
	</div>
{/if}

<style>
	.mark::before {
		content: '\201C';
		display: block;
		height: 1.75rem;
		color: var(--accent);
		font-family: Georgia, 'Times New Roman', serif;
		font-size: 4rem;
		line-height: 1;
	}
</style>
