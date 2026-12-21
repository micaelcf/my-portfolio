<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import type { ExperienceDoc, ProjectDoc } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import AddIcon from '~icons/mingcute/add-line';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import CloseIcon from '~icons/mingcute/close-line';
	import EntryEditor from '../EntryEditor.svelte';
	import GalleryField from '../GalleryField.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import MarkdownField from '../MarkdownField.svelte';
	import MediaField from '../MediaField.svelte';
	import MetaFields from '../MetaFields.svelte';
	import OptionalLocalizedField from '../OptionalLocalizedField.svelte';
	import PeriodField from '../PeriodField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TagsField from '../TagsField.svelte';
	import TextField from '../TextField.svelte';

	interface Props {
		entry: EditorEntry<'project'>;
		/** Every experience, for the optional link; `published` feeds the preview's company. */
		experiences: { id: string; label: string; published: ExperienceDoc | null }[];
	}

	let { entry, experiences }: Props = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	const publishedExperiences = $derived(
		Object.fromEntries(experiences.flatMap((e) => (e.published ? [[e.id, e.published]] : [])))
	);

	async function loadPreview() {
		const [viewModels, page] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ProjectPage.svelte')
		]);
		return { toProjectPageVM: viewModels.toProjectPageVM, ProjectPage: page.default };
	}

	function setVisibility(visibility: ProjectDoc['visibility']) {
		doc.visibility = visibility;
		// Confidential work has no public links; the anonymized company is for confidential only.
		if (visibility === 'confidential') doc.links = { live: null, repo: null };
		else doc.anonymizedCompany = null;
	}

	const section = 'grid gap-4 rounded-lg border border-border bg-surface p-5';
	const heading = 'text-base font-semibold text-fg';
	const select = 'h-10 w-full rounded-lg border border-border bg-surface px-3 text-fg';
</script>

<EntryEditor
	id={entry.id}
	kind="project"
	bind:doc
	published={entry.published}
	title={doc.title.en || doc.slug || 'Untitled project'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/projects')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Projects</span></a
		>
	{/snippet}

	<section class={section} aria-labelledby="project-basics">
		<h2 id="project-basics" class={heading}>Basics</h2>
		<TextField
			id="field-slug"
			label="Slug"
			bind:value={() => doc.slug, (next) => (doc.slug = next ?? '')}
			hint="Lowercase words joined by hyphens; the URL is /projects/<slug>."
		/>
		<LocalizedField bind:value={doc.title} label="Title" path="title" />
		<LocalizedField bind:value={doc.pitch} label="Pitch" path="pitch" multiline />
		<LocalizedField bind:value={doc.role} label="Role" path="role" />
		<PeriodField bind:value={doc.period} path="period" />
		<TagsField bind:value={doc.stack} label="Stack" id="field-stack" />
	</section>

	<section class={section} aria-labelledby="project-context">
		<h2 id="project-context" class={heading}>Context and links</h2>
		<div class="grid gap-4 sm:grid-cols-2">
			<div class="grid content-start gap-1.5">
				<label for="field-visibility" class="text-sm font-medium text-fg">Visibility</label>
				<select
					id="field-visibility"
					class={select}
					bind:value={() => doc.visibility, setVisibility}
				>
					<option value="public">Public</option>
					<option value="confidential">Confidential (NDA)</option>
				</select>
			</div>
			<div class="grid content-start gap-1.5">
				<label for="field-experience" class="text-sm font-medium text-fg">Experience</label>
				<select id="field-experience" class={select} bind:value={doc.experienceId}>
					<option value={null}>None</option>
					{#each experiences as experience (experience.id)}
						<option value={experience.id}
							>{experience.label}{experience.published ? '' : ' (unpublished)'}</option
						>
					{/each}
				</select>
			</div>
		</div>
		{#if doc.visibility === 'confidential'}
			<OptionalLocalizedField
				bind:value={doc.anonymizedCompany}
				label="Anonymized company"
				path="anonymizedCompany"
			/>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2">
				<TextField
					id="field-links-live"
					label="Live URL"
					type="url"
					nullable
					bind:value={doc.links.live}
					placeholder="https://"
				/>
				<TextField
					id="field-links-repo"
					label="Repository URL"
					type="url"
					nullable
					bind:value={doc.links.repo}
					placeholder="https://"
				/>
			</div>
		{/if}
	</section>

	<section class={section} aria-labelledby="project-metrics">
		<h2 id="project-metrics" class={heading}>Metrics</h2>
		<!-- Keyed by the row object, so a row's field state (a pending translation) follows it. -->
		{#each doc.metrics as metric, i (metric)}
			<div class="grid gap-3 border-b border-border pb-4 last:border-b-0">
				<LocalizedField
					bind:value={metric.label}
					label={`Metric ${i + 1} label`}
					path={`metrics.${i}.label`}
				/>
				<div class="flex items-end gap-3">
					<TextField
						id={`field-metrics-${i}-value`}
						label={`Metric ${i + 1} value`}
						bind:value={() => metric.value, (next) => (metric.value = next ?? '')}
						placeholder="12×"
					/>
					<Button
						variant="ghost"
						size="sm"
						aria-label={`Remove metric ${i + 1}`}
						onclick={() => (doc.metrics = doc.metrics.filter((_, j) => j !== i))}
						><CloseIcon aria-hidden="true" /><span>Remove</span></Button
					>
				</div>
			</div>
		{/each}
		<Button
			variant="secondary"
			size="sm"
			class="self-start"
			onclick={() => doc.metrics.push({ label: { en: '', 'pt-BR': '' }, value: '' })}
			><AddIcon aria-hidden="true" /><span>Add metric</span></Button
		>
	</section>

	<section class={section} aria-labelledby="project-media">
		<h2 id="project-media" class={heading}>Media</h2>
		<MediaField bind:value={doc.cover} label="Cover" path="cover" />
		<GalleryField bind:value={doc.gallery} path="gallery" />
	</section>

	<section class={section} aria-labelledby="project-body">
		<h2 id="project-body" class={heading}>Case study</h2>
		<MarkdownField bind:value={doc.body} label="Body" path="body" />
	</section>

	<MetaFields
		bind:title={() => doc.metaTitle ?? null, (next) => (doc.metaTitle = next)}
		bind:description={() => doc.metaDescription ?? null, (next) => (doc.metaDescription = next)}
		fallback="the title and the pitch"
	/>

	{#snippet preview()}
		<PreviewPane
			{doc}
			load={loadPreview}
			refs={(draft) => [draft.cover, ...draft.gallery]}
			map={(m, draft, locale, media) =>
				m.toProjectPageVM(
					draft,
					locale,
					media,
					draft.experienceId ? (publishedExperiences[draft.experienceId] ?? null) : null
				)}
		>
			{#snippet view(m, vm)}
				<m.ProjectPage {vm} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
