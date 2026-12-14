<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import TagsField from '../TagsField.svelte';

	let { entry }: { entry: EditorEntry<'skill_group'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));
</script>

<EntryEditor
	id={entry.id}
	kind="skill_group"
	bind:doc
	published={entry.published}
	title={doc.name.en || 'Untitled skill group'}
>
	{#snippet back()}
		<a href={resolve('/admin/skills')} class="text-sm text-muted hover:text-fg">← Skills</a>
	{/snippet}

	<section class="grid gap-4 rounded-lg border border-border bg-surface p-5">
		<LocalizedField bind:value={doc.name} label="Group name" path="name" />
		<TagsField bind:value={doc.skills} label="Skills" id="field-skills" />
	</section>
</EntryEditor>
