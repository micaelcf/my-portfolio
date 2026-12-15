<!--
	Live preview of a working draft through the real public components and the same view-model
	mappers the ISR routes use (Q20). One locale at a time: wuchale holds a single client locale,
	switched with `loadLocale`. `load` imports the mapper (Shiki, for Markdown) and the public
	components on demand, so they never enter another bundle. The draft is re-mapped once typing
	pauses.
-->
<script lang="ts" generics="T extends object, M, VM">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { loadLocale } from 'wuchale/load-utils';
	import type { Locale, MediaRef } from '#lib/content/docs.ts';
	import type { MediaResolver } from '#lib/content/view-models.ts';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import EyeIcon from '~icons/mingcute/eye-line';
	import '../../../locales/main.loader.svelte.js';

	interface Props {
		doc: T;
		/** Dynamic imports of the mapper and the public component(s). */
		load: () => Promise<M>;
		/** The media the public component shows, resolved like the public pages do. */
		refs: (doc: T) => (MediaRef | null)[];
		/** Builds the view model; may throw while the draft holds unformattable months. */
		map: (modules: M, doc: T, locale: Locale, media: MediaResolver) => VM;
		view: Snippet<[M, VM, Locale]>;
	}

	let { doc, load, refs, map, view }: Props = $props();

	const PREVIEW_DEBOUNCE_MS = 150;
	const LOCALES: { locale: Locale; label: string }[] = [
		{ locale: 'en', label: 'EN' },
		{ locale: 'pt-BR', label: 'pt-BR' }
	];

	let modules = $state<{ value: M } | null>(null);
	let locale = $state<Locale>('en');
	let switching = $state(false);

	let draft = $state(untrack(() => $state.snapshot(doc) as T));
	$effect(() => {
		const next = $state.snapshot(doc) as T;
		const timer = setTimeout(() => (draft = next), PREVIEW_DEBOUNCE_MS);
		return () => clearTimeout(timer);
	});

	const assetIds = $derived(
		refs(draft).flatMap((ref) => (ref && ref.assetId !== '' ? [ref.assetId] : []))
	);
	const media = $derived(assetIds.length > 0 ? resolveMedia({ ids: assetIds }) : null);

	const preview = $derived.by(() => {
		if (modules === null) return null;
		const resolved = media?.current;
		try {
			const vm = map(modules.value, draft, locale, (ref) => resolved?.[ref.assetId] ?? null);
			return { ok: true as const, vm };
		} catch {
			// Months that are not `YYYY-MM` yet cannot be formatted.
			return { ok: false as const };
		}
	});

	// A public component may throw on a draft value the server would refuse (e.g. a time zone
	// `Intl` cannot resolve). The boundary shows a hint; the next draft change retries.
	let retry = $state<(() => void) | null>(null);
	$effect(() => {
		void draft;
		untrack(() => {
			const reset = retry;
			retry = null;
			reset?.();
		});
	});

	onMount(async () => {
		const [value] = await Promise.all([load(), loadLocale('en')]);
		modules = { value };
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
		<h2 id="preview-heading" class="flex items-center gap-2 text-sm font-semibold text-fg">
			<EyeIcon aria-hidden="true" /><span>Live preview</span>
		</h2>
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
		{#if modules === null || preview === null}
			<p class="text-sm text-muted">Loading the preview…</p>
		{:else if !preview.ok}
			<p class="text-sm text-muted">The preview appears once every month is a valid YYYY-MM.</p>
		{:else}
			<svelte:boundary onerror={(_, reset) => (retry = reset)}>
				{@render view(modules.value, preview.vm, locale)}
				{#snippet failed()}
					<p class="text-sm text-muted">
						The preview cannot render this draft yet. Check the values the public page shows.
					</p>
				{/snippet}
			</svelte:boundary>
		{/if}
	</div>
</section>
