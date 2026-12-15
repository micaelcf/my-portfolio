<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import MediaField from '../MediaField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TextField from '../TextField.svelte';

	let { entry }: { entry: EditorEntry<'testimonial'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	async function loadPreview() {
		const [viewModels, section] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/Testimonials.svelte')
		]);
		return { toTestimonialVM: viewModels.toTestimonialVM, Testimonials: section.default };
	}

	const section = 'grid gap-4 rounded-lg border border-border bg-surface p-5';
	const heading = 'text-base font-semibold text-fg';
</script>

<EntryEditor
	id={entry.id}
	kind="testimonial"
	bind:doc
	published={entry.published}
	title={doc.author || 'Untitled testimonial'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/testimonials')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Testimonials</span></a
		>
	{/snippet}

	<section class={section} aria-labelledby="testimonial-author">
		<h2 id="testimonial-author" class={heading}>Who said it</h2>
		<TextField
			id="field-author"
			label="Author"
			bind:value={() => doc.author, (next) => (doc.author = next ?? '')}
		/>
		<LocalizedField bind:value={doc.authorTitle} label="Author title" path="authorTitle" />
		<TextField
			id="field-author-url"
			label="LinkedIn URL"
			type="url"
			placeholder="https://"
			nullable
			bind:value={doc.authorUrl}
		/>
		<LocalizedField bind:value={doc.relation} label="Relation" path="relation" />
	</section>

	<section class={section} aria-labelledby="testimonial-quote">
		<h2 id="testimonial-quote" class={heading}>Quote</h2>
		<LocalizedField bind:value={doc.quote} label="Quote" path="quote" multiline />
		<div class="grid gap-4 sm:grid-cols-2">
			<div class="grid content-start gap-1.5">
				<label for="field-original-locale" class="text-sm font-medium text-fg"
					>Original language</label
				>
				<select
					id="field-original-locale"
					class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-fg"
					aria-describedby="field-original-locale-hint"
					bind:value={doc.originalLocale}
				>
					<option value="en">English</option>
					<option value="pt-BR">Portuguese (pt-BR)</option>
				</select>
				<p id="field-original-locale-hint" class="text-xs text-muted">
					The locale holding the author's own words. The other one is shown as a translation.
				</p>
			</div>
			<TextField
				id="field-given-at"
				label="Given"
				placeholder="YYYY-MM"
				inputmode="numeric"
				bind:value={() => doc.givenAt, (next) => (doc.givenAt = next ?? '')}
			/>
		</div>
	</section>

	<section class={section} aria-labelledby="testimonial-avatar">
		<h2 id="testimonial-avatar" class={heading}>Avatar</h2>
		<MediaField bind:value={doc.avatar} label="Avatar" path="avatar" />
	</section>

	{#snippet preview()}
		<PreviewPane
			{doc}
			load={loadPreview}
			refs={(draft) => [draft.avatar]}
			map={(m, draft, locale, media) => [m.toTestimonialVM(draft, locale, media)]}
		>
			{#snippet view(m, vm)}
				<m.Testimonials items={vm} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
