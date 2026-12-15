<!--
	Editor shell shared by every content kind: working copy vs published snapshot (status, field
	diff, Discard), per-locale completeness badges, and Save / Publish / Unpublish under the gate.
	The kind editor owns `doc` and renders its fields as children.
-->
<script lang="ts" generics="K extends EntryKind">
	import { untrack, type Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { completeness } from '#lib/content/completeness.ts';
	import type { DocByKind, EntryKind } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import {
		discardEntry,
		publishEntry,
		saveEntry,
		unpublishEntry
	} from '#lib/remote/admin-content.remote.ts';
	import Back2Icon from '~icons/mingcute/back-2-line';
	import EyeOffIcon from '~icons/mingcute/eye-off-line';
	import SaveIcon from '~icons/mingcute/save-line';
	import SendIcon from '~icons/mingcute/send-plane-line';
	import { changedPaths, formatMissing } from './doc-diff.ts';
	import { LIST_TOAST_MS, notifyLinkedProjects, notifyRevalidated } from './notify.ts';

	interface Props {
		id: string;
		kind: K;
		doc: DocByKind[K];
		/** Published snapshot when the editor opened (`null` = never published). */
		published: DocByKind[K] | null;
		title: string;
		/** Rendered above the title, e.g. a link back to the list. */
		back?: Snippet;
		children: Snippet;
		preview?: Snippet;
	}

	let {
		id,
		kind,
		doc = $bindable(),
		published: initialPublished,
		title,
		back,
		children,
		preview
	}: Props = $props();

	// The server copies as of the last successful command; the form edits `doc`. The kind editor
	// is keyed by entry id, so the initial values are all this instance ever needs.
	let published = $state(untrack(() => $state.snapshot(initialPublished) as DocByKind[K] | null));
	let saved = $state(untrack(() => $state.snapshot(doc) as DocByKind[K]));
	let busy = $state<'save' | 'publish' | 'unpublish' | 'discard' | null>(null);

	const report = $derived(completeness(kind, doc));
	const missing = $derived({
		en: report.missing.filter((m) => m.locale === 'en').length,
		'pt-BR': report.missing.filter((m) => m.locale === 'pt-BR').length,
		shared: report.missing.filter((m) => m.locale === null).length
	});
	const unsaved = $derived(changedPaths(doc, saved).length > 0);
	const diff = $derived(published === null ? null : changedPaths(doc, published));
	const status = $derived(
		published === null
			? 'Never published'
			: changedPaths(saved, published).length === 0
				? 'Published'
				: 'Unpublished changes'
	);

	const BADGES = [
		{ key: 'en', label: 'EN' },
		{ key: 'pt-BR', label: 'pt-BR' },
		{ key: 'shared', label: 'Shared' }
	] as const;

	async function run<T>(action: NonNullable<typeof busy>, task: () => Promise<T>) {
		busy = action;
		try {
			return await task();
		} catch {
			toast.error(`Could not ${action}: the server reported an error`);
			return null;
		} finally {
			busy = null;
		}
	}

	async function persist(): Promise<boolean> {
		const snapshot = $state.snapshot(doc) as DocByKind[K];
		const result = await saveEntry({ id, kind, doc: snapshot });
		if (!result.ok) {
			toast.error('Not saved: some fields have an invalid format', {
				description: result.issues.join(', '),
				duration: LIST_TOAST_MS
			});
			return false;
		}
		saved = snapshot;
		return true;
	}

	async function save() {
		const ok = await run('save', persist);
		if (ok) toast.success('Draft saved');
	}

	async function publish() {
		await run('publish', async () => {
			if (unsaved && !(await persist())) return;
			const result = await publishEntry({ id });
			if (result.ok) {
				published = $state.snapshot(saved) as DocByKind[K];
				notifyRevalidated('Published', result.failed);
				return;
			}
			if (result.reason === 'incomplete') {
				toast.error(`Cannot publish: ${result.missing.length} required field(s) are missing`, {
					description: result.missing.map(formatMissing).join(', '),
					duration: LIST_TOAST_MS
				});
			} else if (result.reason === 'slug_taken') {
				toast.error('Cannot publish: another published project already uses this slug');
			} else {
				toast.error('Cannot publish: the linked experience is not published');
			}
		});
	}

	async function unpublish() {
		await run('unpublish', async () => {
			const result = await unpublishEntry({ id });
			if (!result.ok) {
				notifyLinkedProjects('unpublish', result.slugs);
				return;
			}
			published = null;
			notifyRevalidated('Unpublished', result.failed);
		});
	}

	async function discard() {
		const snapshot = published;
		if (snapshot === null) return;
		await run('discard', async () => {
			await discardEntry({ id });
			doc = $state.snapshot(snapshot) as DocByKind[K];
			saved = $state.snapshot(snapshot) as DocByKind[K];
			toast.success('Changes discarded: the published version is restored');
		});
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key === 's') {
			event.preventDefault();
			if (busy === null) void save();
		}
	}
</script>

<svelte:window {onkeydown} />

<div class="grid gap-6">
	<header
		class="sticky top-0 z-10 -mx-4 flex flex-wrap items-end justify-between gap-4 border-b border-border bg-bg/95 px-4 py-4 backdrop-blur"
	>
		<div class="grid gap-1">
			{@render back?.()}
			<h1 class="text-2xl font-semibold text-fg">{title}</h1>
			<p class="flex flex-wrap items-center gap-2 text-sm">
				<span
					data-testid="entry-status"
					class={[
						'rounded-full border px-2 py-0.5',
						status === 'Published'
							? 'border-accent/40 text-fg'
							: status === 'Unpublished changes'
								? 'border-amber-500/50 text-fg'
								: 'border-border text-muted'
					]}>{status}</span
				>
				{#if unsaved}
					<span class="text-muted" data-testid="unsaved">Unsaved edits</span>
				{/if}
			</p>
		</div>

		<ul class="flex flex-wrap gap-2" aria-label="Completeness">
			{#each BADGES as badge (badge.key)}
				{@const count = missing[badge.key]}
				{#if badge.key !== 'shared' || count > 0}
					<li
						data-testid={`badge-${badge.key}`}
						class={[
							'rounded-full border px-3 py-1 font-mono text-xs',
							count === 0 ? 'border-accent/40 text-fg' : 'border-amber-500/50 text-fg'
						]}
					>
						{badge.label} · {count === 0 ? 'complete' : `${count} missing`}
					</li>
				{/if}
			{/each}
		</ul>

		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" disabled={busy !== null} onclick={save}
				><SaveIcon aria-hidden="true" /><span>{busy === 'save' ? 'Saving…' : 'Save'}</span></Button
			>
			<Button disabled={busy !== null} onclick={publish}
				><SendIcon aria-hidden="true" /><span>{busy === 'publish' ? 'Publishing…' : 'Publish'}</span
				></Button
			>
			{#if published !== null}
				<Button variant="ghost" disabled={busy !== null} onclick={unpublish}
					><EyeOffIcon aria-hidden="true" /><span>Unpublish</span></Button
				>
			{/if}
		</div>
	</header>

	<div class="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
		<form
			class="grid content-start gap-6"
			novalidate
			onsubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			{@render children()}
		</form>

		<aside class="grid content-start gap-6">
			<section
				aria-labelledby="diff-heading"
				class="grid gap-3 rounded-lg border border-border bg-surface p-4"
			>
				<div class="flex items-center justify-between gap-2">
					<h2 id="diff-heading" class="text-sm font-semibold text-fg">Changes vs published</h2>
					<Button
						variant="ghost"
						size="sm"
						disabled={busy !== null || published === null || diff?.length === 0}
						onclick={discard}><Back2Icon aria-hidden="true" /><span>Discard</span></Button
					>
				</div>
				{#if diff === null}
					<p class="text-sm text-muted">Not published yet.</p>
				{:else if diff.length === 0}
					<p class="text-sm text-muted">No changes.</p>
				{:else}
					<ul class="grid gap-1 font-mono text-xs text-fg" data-testid="diff-paths">
						{#each diff as path (path)}
							<li>{path}</li>
						{/each}
					</ul>
				{/if}
			</section>

			{#if report.missing.length > 0}
				<details class="rounded-lg border border-border bg-surface p-4">
					<summary class="cursor-pointer text-sm font-semibold text-fg">
						Missing for publishing ({report.missing.length})
					</summary>
					<ul class="mt-3 grid gap-1 font-mono text-xs text-muted">
						{#each report.missing as field (`${field.path}|${field.locale}`)}
							<li>{formatMissing(field)}</li>
						{/each}
					</ul>
				</details>
			{/if}

			{@render preview?.()}
		</aside>
	</div>
</div>
