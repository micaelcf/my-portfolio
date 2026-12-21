<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import AddIcon from '~icons/mingcute/add-line';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import CloseIcon from '~icons/mingcute/close-line';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import MediaField from '../MediaField.svelte';
	import PeriodField from '../PeriodField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TagsField from '../TagsField.svelte';
	import TextField from '../TextField.svelte';

	let { entry }: { entry: EditorEntry<'experience'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	async function loadPreview() {
		const [viewModels, item] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ExperienceItem.svelte')
		]);
		return { toExperienceVM: viewModels.toExperienceVM, ExperienceItem: item.default };
	}

	const section = 'grid gap-4 rounded-lg border border-border bg-surface p-5';
	const heading = 'text-base font-semibold text-fg';
</script>

<EntryEditor
	id={entry.id}
	kind="experience"
	bind:doc
	published={entry.published}
	title={doc.company || 'Untitled experience'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/experiences')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Experiences</span></a
		>
	{/snippet}

	<section class={section} aria-labelledby="experience-role">
		<h2 id="experience-role" class={heading}>Role</h2>
		<TextField
			id="field-company"
			label="Company"
			bind:value={() => doc.company, (next) => (doc.company = next ?? '')}
		/>
		<LocalizedField bind:value={doc.title} label="Title" path="title" />
		<PeriodField bind:value={doc.period} path="period" />
		<LocalizedField bind:value={doc.location} label="Location" path="location" />
		<div class="grid content-start gap-1.5 sm:max-w-xs">
			<label for="field-work-mode" class="text-sm font-medium text-fg">Work mode</label>
			<select
				id="field-work-mode"
				class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-fg"
				bind:value={doc.workMode}
			>
				<option value="onsite">On-site</option>
				<option value="hybrid">Hybrid</option>
				<option value="remote">Remote</option>
			</select>
		</div>
		<TagsField bind:value={doc.stack} label="Stack" id="field-stack" />
	</section>

	<section class={section} aria-labelledby="experience-story">
		<h2 id="experience-story" class={heading}>Summary and highlights</h2>
		<LocalizedField bind:value={doc.summary} label="Summary" path="summary" multiline />
		<!-- Keyed by the row object, so a row's field state (a pending translation) follows it. -->
		{#each doc.highlights as highlight, i (highlight)}
			<div class="grid gap-2 border-b border-border pb-4 last:border-b-0">
				<LocalizedField
					bind:value={doc.highlights[i]}
					label={`Highlight ${i + 1}`}
					path={`highlights.${i}`}
				/>
				<Button
					variant="ghost"
					size="sm"
					class="self-start"
					onclick={() => (doc.highlights = doc.highlights.filter((_, j) => j !== i))}
					><CloseIcon aria-hidden="true" /><span>Remove highlight {i + 1}</span></Button
				>
			</div>
		{/each}
		<Button
			variant="secondary"
			size="sm"
			class="self-start"
			onclick={() => doc.highlights.push({ en: '', 'pt-BR': '' })}
			><AddIcon aria-hidden="true" /><span>Add highlight</span></Button
		>
	</section>

	<section class={section} aria-labelledby="experience-logo">
		<h2 id="experience-logo" class={heading}>Logo</h2>
		<MediaField bind:value={doc.companyLogo} label="Company logo" path="companyLogo" />
	</section>

	{#snippet preview()}
		<PreviewPane
			{doc}
			load={loadPreview}
			refs={(draft) => [draft.companyLogo]}
			map={(m, draft, locale, media) => m.toExperienceVM(draft, locale, media)}
		>
			{#snippet view(m, vm, locale)}
				<m.ExperienceItem {vm} {locale} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
