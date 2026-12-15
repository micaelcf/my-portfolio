<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { emptyDoc } from '#lib/content/docs.ts';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import OptionalLocalizedField from '../OptionalLocalizedField.svelte';
	import PeriodField from '../PeriodField.svelte';
	import TextField from '../TextField.svelte';

	let { entry }: { entry: EditorEntry<'education'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	async function loadPreview() {
		const [viewModels, section] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ResumeEducation.svelte')
		]);
		return { toResumeVM: viewModels.toResumeVM, ResumeEducation: section.default };
	}
</script>

<EntryEditor
	id={entry.id}
	kind="education"
	bind:doc
	published={entry.published}
	title={doc.institution || 'Untitled education'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/education')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Education</span></a
		>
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
						education: [draft],
						certifications: [],
						skills: []
					},
					locale,
					media
				).education}
		>
			{#snippet view(m, vm)}
				<m.ResumeEducation items={vm} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
