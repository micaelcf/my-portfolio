<!--
	Search and sharing overrides (`metaTitle`, `metaDescription`): optional, blank falls back to the
	page's own copy. Length hints are advisory and never block publishing.
-->
<script lang="ts">
	import type { Localized } from '#lib/content/docs.ts';
	import {
		META_DESCRIPTION_RANGE,
		META_TITLE_MAX,
		metaWarnings
	} from '#lib/content/completeness.ts';
	import OptionalLocalizedField from './OptionalLocalizedField.svelte';

	interface Props {
		title: Localized<string> | null;
		description: Localized<string> | null;
		/** What the page uses when a value is left out. */
		fallback: string;
	}

	let { title = $bindable(), description = $bindable(), fallback }: Props = $props();

	const warnings = $derived(metaWarnings({ metaTitle: title, metaDescription: description }));
	const [min, max] = META_DESCRIPTION_RANGE;
</script>

<section
	class="grid gap-4 rounded-lg border border-border bg-surface p-5"
	aria-labelledby="meta-fields"
>
	<h2 id="meta-fields" class="text-base font-semibold text-fg">Search and sharing</h2>
	<p class="text-sm text-muted">
		Optional. Left out, the page uses {fallback}. Titles fit in {META_TITLE_MAX} characters, descriptions
		in {min}-{max}.
	</p>
	<OptionalLocalizedField bind:value={title} label="Meta title" path="metaTitle" />
	<OptionalLocalizedField
		bind:value={description}
		label="Meta description"
		path="metaDescription"
		multiline
	/>
	{#if warnings.length > 0}
		<ul class="grid gap-1 font-mono text-xs text-muted" data-meta-warnings>
			{#each warnings as warning (`${warning.path}|${warning.locale}`)}
				<li>
					{warning.path === 'metaTitle' ? 'Meta title' : 'Meta description'} ({warning.locale}): {warning.length}
					characters, {warning.path === 'metaTitle'
						? `over ${META_TITLE_MAX}`
						: `outside ${min}-${max}`}
				</li>
			{/each}
		</ul>
	{/if}
</section>
