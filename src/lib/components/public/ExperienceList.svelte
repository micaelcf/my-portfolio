<!--
	Home experience list: the most recent roles stay open and older ones fold behind a native
	`<details>` disclosure. It works without JS, keeps every role in the HTML for crawlers, and
	animates its height where `::details-content` is supported.
-->
<script lang="ts">
	import type { ExperienceVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import DownIcon from '~icons/mingcute/down-line';
	import ExperienceItem from './ExperienceItem.svelte';

	interface Props {
		experiences: ExperienceVM[];
		locale: Locale;
		/** Roles shown before the disclosure. */
		visible?: number;
	}

	let { experiences, locale, visible = 5 }: Props = $props();

	const recent = $derived(experiences.slice(0, visible));
	const earlier = $derived(experiences.slice(visible));
</script>

<div class="-mx-4 grid gap-2 sm:-mx-5">
	{#each recent as experience, i (i)}
		<ExperienceItem vm={experience} {locale} />
	{/each}
</div>
{#if earlier.length > 0}
	<details class="earlier -mx-4 sm:-mx-5" data-earlier-roles>
		<summary
			class="mx-4 mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-medium text-fg transition-colors duration-150 select-none hover:border-accent hover:text-accent sm:mx-5"
		>
			<span class="when-closed">Show {earlier.length} earlier roles</span>
			<span class="when-open">Hide earlier roles</span>
			<DownIcon aria-hidden="true" class="chevron" />
		</summary>
		<div class="mt-2 grid gap-2">
			{#each earlier as experience, i (i)}
				<ExperienceItem vm={experience} {locale} />
			{/each}
		</div>
	</details>
{/if}

<style>
	.earlier summary {
		list-style: none;
	}

	.earlier summary::-webkit-details-marker {
		display: none;
	}

	.earlier .when-open,
	.earlier[open] .when-closed {
		display: none;
	}

	.earlier[open] .when-open {
		display: inline;
	}

	.earlier :global(.chevron) {
		transition: transform 0.2s ease;
	}

	.earlier[open] :global(.chevron) {
		transform: rotate(180deg);
	}

	.earlier {
		interpolate-size: allow-keywords;
	}

	.earlier::details-content {
		block-size: 0;
		overflow: clip;
		transition:
			block-size 0.35s ease,
			content-visibility 0.35s allow-discrete;
	}

	.earlier[open]::details-content {
		block-size: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.earlier::details-content,
		.earlier :global(.chevron) {
			transition: none;
		}
	}
</style>
