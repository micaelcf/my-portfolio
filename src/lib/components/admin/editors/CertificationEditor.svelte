<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { endsBeforeStart } from '#lib/content/completeness.ts';
	import { emptyDoc } from '#lib/content/docs.ts';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TextField from '../TextField.svelte';

	let { entry }: { entry: EditorEntry<'certification'> } = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	// The same rule the publish gate applies to `expiresAt`.
	const expiresEarly = $derived(endsBeforeStart({ start: doc.issuedAt, end: doc.expiresAt }));
	const ORDER_ERROR_ID = 'field-expires-at-order';

	async function loadPreview() {
		const [viewModels, section] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ResumeCertifications.svelte')
		]);
		return { toResumeVM: viewModels.toResumeVM, ResumeCertifications: section.default };
	}
</script>

<EntryEditor
	id={entry.id}
	kind="certification"
	bind:doc
	published={entry.published}
	title={doc.name.en || doc.issuer || 'Untitled certification'}
>
	{#snippet back()}
		<a
			href={resolve('/admin/certifications')}
			class="inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>Certifications</span></a
		>
	{/snippet}

	<section class="grid gap-4 rounded-lg border border-border bg-surface p-5">
		<LocalizedField bind:value={doc.name} label="Name" path="name" />
		<TextField
			id="field-issuer"
			label="Issuer"
			bind:value={() => doc.issuer, (next) => (doc.issuer = next ?? '')}
		/>
		<div class="grid gap-4 sm:grid-cols-2">
			<TextField
				id="field-issued-at"
				label="Issued"
				placeholder="YYYY-MM"
				inputmode="numeric"
				bind:value={() => doc.issuedAt, (next) => (doc.issuedAt = next ?? '')}
			/>
			<TextField
				id="field-expires-at"
				label="Expires"
				placeholder="YYYY-MM"
				inputmode="numeric"
				nullable
				hint="Leave empty if it does not expire."
				bind:value={doc.expiresAt}
				aria-invalid={expiresEarly}
				aria-describedby={expiresEarly ? ORDER_ERROR_ID : undefined}
			/>
		</div>
		{#if expiresEarly}
			<p id={ORDER_ERROR_ID} role="alert" class="text-sm text-red-700 dark:text-red-400">
				Expires before it was issued
			</p>
		{/if}
		<TextField
			id="field-credential-url"
			label="Credential URL"
			type="url"
			placeholder="https://"
			nullable
			bind:value={doc.credentialUrl}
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
						education: [],
						certifications: [draft],
						skills: []
					},
					locale,
					media
				).certifications}
		>
			{#snippet view(m, vm)}
				<m.ResumeCertifications items={vm} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
