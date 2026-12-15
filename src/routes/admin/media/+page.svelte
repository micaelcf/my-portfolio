<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import { toast } from 'svelte-sonner';
	import { SvelteMap } from 'svelte/reactivity';
	import { notifyRevalidated } from '#lib/components/admin/notify.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import { deleteMedia, listMedia, type MediaListItem } from '#lib/remote/admin-media.remote.ts';
	import { MEDIA_ACCEPT, uploadMedia } from '#lib/admin/upload.ts';
	import DeleteIcon from '~icons/mingcute/delete-2-line';
	import PdfIcon from '~icons/mingcute/pdf-line';
	import UploadIcon from '~icons/mingcute/upload-2-line';

	const media = listMedia({});

	let uploading = $state(0);
	let confirming = $state<MediaListItem | null>(null);
	/** Why a delete was refused, per asset; stays visible until the next attempt. */
	const refusals = new SvelteMap<string, string>();

	async function upload(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const files = [...(input.files ?? [])];
		input.value = '';
		uploading = files.length;
		let added = 0;
		for (const file of files) {
			const result = await uploadMedia(file);
			if (result.ok) {
				added++;
				toast.success(`Uploaded “${file.name}”`);
			} else {
				toast.error(result.message);
			}
			uploading--;
		}
		if (added > 0) await media.refresh();
	}

	async function remove(item: MediaListItem) {
		confirming = null;
		refusals.delete(item.assetId);
		try {
			const result = await deleteMedia(item.assetId);
			if (result.ok) {
				notifyRevalidated(`Deleted “${item.originalName}”`, result.failed);
				await media.refresh();
			} else {
				const message = `Can’t delete “${item.originalName}”: used by ${result.usedBy.join(', ')}. Remove it there first.`;
				refusals.set(item.assetId, message);
				toast.error(message);
			}
		} catch {
			toast.error(`Deleting “${item.originalName}” failed`);
		}
	}

	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
</script>

<svelte:head>
	<title>Media · Backoffice</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-2xl font-semibold text-fg">Media library</h1>
			<p class="text-sm text-muted">
				JPEG, PNG, WebP, AVIF or PDF. Images are downscaled in the browser, then converted to AVIF
				and WebP. HEIC is not supported: export photos as JPEG.
			</p>
		</div>
		<label class={[buttonClasses('primary'), 'cursor-pointer focus-within:outline-2']}>
			<UploadIcon aria-hidden="true" />
			<span>{uploading > 0 ? `Uploading ${uploading}…` : 'Upload files'}</span>
			<input
				type="file"
				class="sr-only"
				accept={MEDIA_ACCEPT}
				multiple
				disabled={uploading > 0}
				onchange={upload}
			/>
		</label>
	</header>

	{#if (await media).length === 0}
		<p class="text-muted">No media yet.</p>
	{:else}
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4" aria-label="Media">
			{#each await media as item (item.assetId)}
				<li
					class="flex flex-col overflow-hidden rounded-lg border border-border bg-surface"
					data-asset-id={item.assetId}
				>
					<div class="flex aspect-[4/3] items-center justify-center bg-surface-2">
						{#if item.thumbSrc}
							<img
								src={item.thumbSrc}
								alt=""
								width={item.width}
								height={item.height}
								loading="lazy"
								class="size-full object-contain"
							/>
						{:else}
							<span class="flex flex-col items-center gap-1 font-mono text-sm text-muted">
								<PdfIcon aria-hidden="true" class="size-8" />
								<span>PDF</span>
							</span>
						{/if}
					</div>
					<div class="flex flex-1 flex-col gap-2 p-3">
						<p class="truncate text-sm font-medium text-fg" title={item.originalName}>
							{item.originalName}
						</p>
						<p class="text-xs text-muted">
							{item.kind === 'image' && item.width && item.height
								? `${item.width}×${item.height} · `
								: ''}{dateFormat.format(new Date(item.createdAt))}
						</p>
						{#if refusals.has(item.assetId)}
							<p role="alert" class="text-xs text-red-500">{refusals.get(item.assetId)}</p>
						{/if}
						<Button
							variant="secondary"
							size="sm"
							class="mt-auto self-start"
							aria-label={`Delete ${item.originalName}`}
							onclick={() => (confirming = item)}
						>
							<DeleteIcon aria-hidden="true" />
							<span>Delete</span>
						</Button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<AlertDialog.Root
	open={confirming !== null}
	onOpenChange={(open) => {
		if (!open) confirming = null;
	}}
>
	<AlertDialog.Portal>
		<AlertDialog.Overlay class="fixed inset-0 z-40 bg-black/60" />
		<AlertDialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[min(28rem,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-surface p-6 shadow-xl"
		>
			<AlertDialog.Title class="text-lg font-semibold text-fg">Delete this file?</AlertDialog.Title>
			<AlertDialog.Description class="mt-2 text-sm text-muted">
				“{confirming?.originalName}” and all its variants will be permanently removed.
			</AlertDialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<AlertDialog.Cancel class={buttonClasses('ghost', 'sm')}>Cancel</AlertDialog.Cancel>
				<AlertDialog.Action
					class={buttonClasses('primary', 'sm')}
					onclick={() => confirming && remove(confirming)}
				>
					Delete
				</AlertDialog.Action>
			</div>
		</AlertDialog.Content>
	</AlertDialog.Portal>
</AlertDialog.Root>
