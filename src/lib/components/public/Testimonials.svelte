<!--
	"What people say" bento grid (home page and the testimonial editor preview). The longest quote
	gets the large tile; the others follow in list order in smaller, alternating tiles. The grid
	answers to its own width (container query), so it is one column in narrow places.
-->
<script lang="ts">
	import type { TestimonialVM } from '#lib/content/view-models.ts';
	import { reveal } from '#lib/motion/reveal.ts';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import Picture from './Picture.svelte';

	let { items }: { items: TestimonialVM[] } = $props();

	/** 12-column spans for `count` tiles: large tile first, then pairs that mirror, a lone last tile spans the row. */
	function spansFor(count: number): number[] {
		if (count === 1) return [12];
		if (count === 2) return [7, 5];
		const spans = [7, 5, 5];
		for (let rest = count - 3, pair = 0; rest > 0; rest -= 2, pair++) {
			if (rest === 1) spans.push(12);
			else spans.push(...(pair % 2 === 0 ? [5, 7] : [7, 5]));
		}
		return spans;
	}

	function initialsOf(name: string): string {
		return name
			.split(/\s+/)
			.filter(Boolean)
			.map((word) => word[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}

	const tiles = $derived.by(() => {
		const lengths = items.map((t) => t.quote.reduce((sum, p) => sum + p.length, 0));
		let lead = 0;
		for (let i = 1; i < lengths.length; i++) if (lengths[i] > lengths[lead]) lead = i;
		const ordered = items.length === 0 ? [] : [items[lead], ...items.filter((_, i) => i !== lead)];
		const spans = spansFor(ordered.length);
		return ordered.map((vm, i) => ({
			vm,
			span: spans[i],
			large: i === 0,
			tall: i === 0 && ordered.length >= 3
		}));
	});
</script>

<div class="frame">
	<ul class="bento" data-testimonials>
		{#each tiles as { vm, span, large, tall }, i (i)}
			<li
				class={[
					'tile rounded-2xl border border-border p-6 transition-colors duration-200 hover:border-accent/40 sm:p-7',
					{ large, tall }
				]}
				style:--span={span}
				data-testimonial
				data-size={large ? 'large' : 'small'}
				use:reveal={{ delay: i * 80 }}
			>
				<figure class="flex h-full flex-col gap-5">
					<span class="mark" aria-hidden="true"></span>
					<blockquote
						class={[
							'grid gap-3 text-pretty text-fg',
							large ? 'text-lg leading-relaxed sm:text-xl' : 'text-base leading-relaxed'
						]}
					>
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
			</li>
		{/each}
	</ul>
</div>

<style>
	.frame {
		container-type: inline-size;
	}

	.bento {
		display: grid;
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		background: var(--surface);
	}

	.tile.large {
		background:
			radial-gradient(
				circle at 0% 0%,
				color-mix(in srgb, var(--accent) 9%, transparent),
				transparent 55%
			),
			var(--surface);
	}

	.mark::before {
		content: '\201C';
		display: block;
		height: 1.75rem;
		color: var(--accent);
		font-family: Georgia, 'Times New Roman', serif;
		font-size: 4rem;
		line-height: 1;
	}

	.large .mark::before {
		height: 2.5rem;
		font-size: 6rem;
	}

	@container (min-width: 36rem) {
		.bento {
			grid-template-columns: repeat(12, minmax(0, 1fr));
		}

		.tile {
			grid-column: span var(--span);
		}

		.tile.tall {
			grid-row: span 2;
		}
	}
</style>
