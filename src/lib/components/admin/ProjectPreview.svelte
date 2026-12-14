<!--
	Live preview of the working draft through the real public `ProjectPage` and the same
	`toProjectPageVM` mapper the ISR route uses (Q20). One locale at a time: wuchale holds a single
	client locale, switched with `loadLocale`. The mapper (Shiki) and the page load on demand so
	they never enter another bundle.
-->
<script lang="ts">
	import { onMount, untrack, type Component } from 'svelte';
	import { loadLocale } from 'wuchale/load-utils';
	import type { ExperienceDoc, Locale, MediaRef, ProjectDoc } from '#lib/content/docs.ts';
	import type { ProjectPageVM, toProjectPageVM } from '#lib/content/view-models.ts';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import '../../../locales/main.loader.svelte.js';

	interface Props {
		doc: ProjectDoc;
		/** Published experiences by entry id, for the linked company. */
		experiences: Record<string, ExperienceDoc>;
	}

	let { doc, experiences }: Props = $props();

	const PREVIEW_DEBOUNCE_MS = 150;
	const LOCALES: { locale: Locale; label: string }[] = [
		{ locale: 'en', label: 'EN' },
		{ locale: 'pt-BR', label: 'pt-BR' }
	];

	let modules = $state<{
		toVM: typeof toProjectPageVM;
		Page: Component<{ vm: ProjectPageVM }>;
	} | null>(null);
	let locale = $state<Locale>('en');
	let switching = $state(false);

	// Markdown rendering is the expensive part: re-map only once typing pauses.
	let draft = $state(untrack(() => $state.snapshot(doc)));
	$effect(() => {
		const next = $state.snapshot(doc);
		const timer = setTimeout(() => (draft = next), PREVIEW_DEBOUNCE_MS);
		return () => clearTimeout(timer);
	});

	const assetIds = $derived(
		[draft.cover, ...draft.gallery].flatMap((ref) =>
			ref && ref.assetId !== '' ? [ref.assetId] : []
		)
	);
	const media = $derived(assetIds.length > 0 ? resolveMedia({ ids: assetIds }) : null);

	const preview = $derived.by(() => {
		if (modules === null) return null;
		const resolved = media?.current;
		const resolver = (ref: MediaRef) => resolved?.[ref.assetId] ?? null;
		const experience = draft.experienceId ? (experiences[draft.experienceId] ?? null) : null;
		try {
			return { vm: modules.toVM(draft, locale, resolver, experience) };
		} catch {
			// A draft may hold a period that is not a `YYYY-MM` month yet; dates cannot be formatted.
			return { vm: null };
		}
	});

	onMount(async () => {
		const [viewModels, page] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/ProjectPage.svelte'),
			loadLocale('en')
		]);
		modules = { toVM: viewModels.toProjectPageVM, Page: page.default };
	});

	async function show(next: Locale) {
		switching = true;
		try {
			await loadLocale(next);
			locale = next;
		} finally {
			switching = false;
		}
	}
</script>

<section
	aria-labelledby="preview-heading"
	class="grid gap-3 rounded-lg border border-border bg-surface p-4"
>
	<div class="flex items-center justify-between gap-2">
		<h2 id="preview-heading" class="text-sm font-semibold text-fg">Live preview</h2>
		<div role="group" aria-label="Preview locale" class="flex gap-1">
			{#each LOCALES as option (option.locale)}
				<button
					type="button"
					class={[
						'rounded-full border px-3 py-1 font-mono text-xs',
						locale === option.locale
							? 'border-accent bg-accent/10 text-fg'
							: 'border-border text-muted hover:text-fg'
					]}
					aria-pressed={locale === option.locale}
					disabled={switching}
					onclick={() => show(option.locale)}>{option.label}</button
				>
			{/each}
		</div>
	</div>
	<div
		data-testid="preview"
		lang={locale}
		class="max-h-[80vh] overflow-auto rounded-md border border-border bg-bg p-6"
	>
		{#if preview === null}
			<p class="text-sm text-muted">Loading the preview…</p>
		{:else if preview.vm === null}
			<p class="text-sm text-muted">
				The preview appears once the period has valid months (YYYY-MM).
			</p>
		{:else if modules}
			<modules.Page vm={preview.vm} />
		{/if}
	</div>
</section>
