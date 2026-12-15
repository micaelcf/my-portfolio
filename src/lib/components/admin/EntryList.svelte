<!--
	List of one content kind in public order: status, move up/down (persists `position`, public
	immediately), featured flag for projects, create and delete (unpublished entries only).
-->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import type { EntryKind } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import {
		createEntry,
		deleteEntry,
		reorderEntries,
		setFeatured,
		type EntryRow
	} from '#lib/remote/admin-content.remote.ts';
	import AddIcon from '~icons/mingcute/add-line';
	import ArrowDownIcon from '~icons/mingcute/arrow-down-line';
	import ArrowUpIcon from '~icons/mingcute/arrow-up-line';
	import DeleteIcon from '~icons/mingcute/delete-2-line';
	import { notifyLinkedProjects, notifyRevalidated } from './notify.ts';

	interface Props {
		kind: Exclude<EntryKind, 'profile'>;
		title: string;
		/** Singular noun for buttons ("project"). */
		noun: string;
		rows: EntryRow[];
		hrefFor: (id: string) => string;
		/** Navigates to a freshly created entry. */
		onopen: (id: string) => void;
	}

	let { kind, title, noun, rows, hrefFor, onopen }: Props = $props();

	let busy = $state(false);

	async function act(failure: string, task: () => Promise<void>) {
		busy = true;
		try {
			await task();
		} catch {
			toast.error(failure);
		} finally {
			busy = false;
		}
	}

	function move(from: number, to: number) {
		const ids = rows.map((row) => row.id);
		const [id] = ids.splice(from, 1);
		ids.splice(to, 0, id);
		return act('The new order was not saved', async () => {
			const { failed } = await reorderEntries({ kind, ids });
			await invalidateAll();
			notifyRevalidated('Order saved', failed);
		});
	}

	function feature(row: EntryRow, featured: boolean) {
		return act('The featured flag was not saved', async () => {
			const { failed } = await setFeatured({ id: row.id, featured });
			await invalidateAll();
			notifyRevalidated(
				featured ? `“${row.label}” is featured` : `“${row.label}” is no longer featured`,
				failed
			);
		});
	}

	function create() {
		return act(`The ${noun} was not created`, async () => {
			const { id } = await createEntry({ kind });
			onopen(id);
		});
	}

	function remove(row: EntryRow) {
		if (!confirm(`Delete “${row.label}”? This cannot be undone.`)) return;
		return act(`“${row.label}” was not deleted`, async () => {
			const result = await deleteEntry({ id: row.id });
			if (!result.ok) {
				notifyLinkedProjects('delete', result.slugs);
				return;
			}
			await invalidateAll();
			toast.success(`Deleted “${row.label}”`);
		});
	}

	const STATUS_LABEL = {
		draft: 'Never published',
		published: 'Published',
		changed: 'Unpublished changes'
	} as const;
</script>

<div class="grid gap-6">
	<header class="flex flex-wrap items-center justify-between gap-4">
		<h1 class="text-2xl font-semibold text-fg">{title}</h1>
		<Button disabled={busy} onclick={create}
			><AddIcon aria-hidden="true" /><span>New {noun}</span></Button
		>
	</header>

	{#if rows.length === 0}
		<p class="text-sm text-muted">Nothing here yet.</p>
	{:else}
		<ol class="grid gap-2" aria-label={`${title} in public order`}>
			{#each rows as row, i (row.id)}
				<li
					class="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3"
					data-entry-id={row.id}
				>
					<span class="w-6 font-mono text-xs text-faint">{i + 1}</span>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- hrefFor returns a resolved path -->
					<a
						href={hrefFor(row.id)}
						class="min-w-0 flex-1 truncate font-medium text-fg hover:underline">{row.label}</a
					>
					<span
						class={[
							'rounded-full border px-2 py-0.5 text-xs',
							row.status === 'published'
								? 'border-accent/40 text-fg'
								: row.status === 'changed'
									? 'border-amber-500/50 text-fg'
									: 'border-border text-muted'
						]}>{STATUS_LABEL[row.status]}</span
					>
					{#if kind === 'project'}
						<label class="flex items-center gap-2 text-xs text-muted">
							<input
								type="checkbox"
								checked={row.featured}
								disabled={busy}
								onchange={(event) => feature(row, event.currentTarget.checked)}
							/>
							Featured
						</label>
					{/if}
					<div class="flex gap-1">
						<Button
							variant="ghost"
							size="sm"
							aria-label={`Move ${row.label} up`}
							disabled={busy || i === 0}
							onclick={() => move(i, i - 1)}><ArrowUpIcon aria-hidden="true" /></Button
						>
						<Button
							variant="ghost"
							size="sm"
							aria-label={`Move ${row.label} down`}
							disabled={busy || i === rows.length - 1}
							onclick={() => move(i, i + 1)}><ArrowDownIcon aria-hidden="true" /></Button
						>
						{#if row.status === 'draft'}
							<Button
								variant="ghost"
								size="sm"
								aria-label={`Delete ${row.label}`}
								disabled={busy}
								onclick={() => remove(row)}
								><DeleteIcon aria-hidden="true" /><span>Delete</span></Button
							>
						{/if}
					</div>
				</li>
			{/each}
		</ol>
	{/if}
</div>
