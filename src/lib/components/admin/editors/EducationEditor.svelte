<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import OptionalLocalizedField from '../OptionalLocalizedField.svelte';
	import PeriodField from '../PeriodField.svelte';
	import TextField from '../TextField.svelte';

	let { entry }: { entry: EditorEntry<'education'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));
</script>

<EntryEditor
	id={entry.id}
	kind="education"
	bind:doc
	published={entry.published}
	title={doc.institution || 'Untitled education'}
>
	{#snippet back()}
		<a href={resolve('/admin/education')} class="text-sm text-muted hover:text-fg">← Education</a>
	{/snippet}

	<section class="grid gap-4 rounded-lg border border-border bg-surface p-5">
		<TextField
			id="field-institution"
			label="Institution"
			bind:value={() => doc.institution, (next) => (doc.institution = next ?? '')}
		/>
		<LocalizedField bind:value={doc.degree} label="Degree" path="degree" />
		<LocalizedField bind:value={doc.field} label="Field of study" path="field" />
		<PeriodField bind:value={doc.period} path="period" />
		<OptionalLocalizedField
			bind:value={doc.description}
			label="Description"
			path="description"
			multiline
		/>
	</section>
</EntryEditor>
