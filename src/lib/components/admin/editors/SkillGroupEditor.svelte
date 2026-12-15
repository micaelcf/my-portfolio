<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { emptyDoc } from '#lib/content/docs.ts';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TagsField from '../TagsField.svelte';

	let { entry }: { entry: EditorEntry<'skill_group'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	async function loadPreview() {
		const [viewModels, section] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ResumeSkills.svelte')
		]);
		return { toResumeVM: viewModels.toResumeVM, ResumeSkills: section.default };
	}
</script>

<EntryEditor
	id={entry.id}
	kind="skill_group"
	bind:doc
	published={entry.published}
	title={doc.name.en || 'Untitled skill group'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/skills')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Skills</span></a
		>
	{/snippet}

	<section class="grid gap-4 rounded-lg border border-border bg-surface p-5">
		<LocalizedField bind:value={doc.name} label="Group name" path="name" />
		<TagsField bind:value={doc.skills} label="Skills" id="field-skills" />
	</section>

	{#snippet preview()}
		<!-- The résumé mapper maps the profile too; the section preview ignores that part. -->
		<PreviewPane
			{doc}
			load={loadPreview}
			refs={() => []}
			map={(m, draft, locale, media) =>
				m.toResumeVM(
					{
						profile: emptyDoc('profile'),
						resumeLocales: [],
						experiences: [],
						education: [],
						certifications: [],
						skills: [draft]
					},
					locale,
					media
				).skills}
		>
			{#snippet view(m, vm)}
				<m.ResumeSkills groups={vm} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
