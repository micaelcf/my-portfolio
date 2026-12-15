<!--
	Media library dialog: pick an uploaded image, or upload a new one (downscaled in the browser,
	then `POST /api/admin/media`) and pick it from the refreshed list.
-->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { toast } from 'svelte-sonner';
	import { DOWNSCALE_TYPES } from '#lib/admin/downscale.ts';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import { listMedia } from '#lib/remote/admin-media.remote.ts';
	import { uploadMedia } from '#lib/admin/upload.ts';
	import CloseIcon from '~icons/mingcute/close-line';
	import UploadIcon from '~icons/mingcute/upload-2-line';

	interface Props {
		open?: boolean;
		title?: string;
		onpick: (assetId: string) => void;
	}

	let { open = $bindable(false), title = 'Choose an image', onpick }: Props = $props();

	const media = $derived(open ? listMedia({ kind: 'image' }) : null);
	let uploading = $state(false);

	async function upload(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		uploading = true;
		try {
			const result = await uploadMedia(file);
			if (!result.ok) {
				toast.error(result.message);
				return;
			}
			await media?.refresh();
			toast.success(`Uploaded “${file.name}”`);
		} catch {
			toast.error(`Uploading “${file.name}” failed`);
		} finally {
			uploading = false;
		}
	}

	function pick(assetId: string) {
		onpick(assetId);
		open = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-40 bg-black/60" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(56rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-auto rounded-xl border border-border bg-surface p-6 shadow-2xl"
		>
			<div class="flex items-start justify-between gap-4">
				<div>
					<Dialog.Title class="text-lg font-semibold text-fg">{title}</Dialog.Title>
					<Dialog.Description class="text-sm text-muted">
						Pick an image from the library or upload a new one.
					</Dialog.Description>
				</div>
				<Dialog.Close class={buttonClasses('ghost', 'sm')}
					><CloseIcon aria-hidden="true" /><span>Close</span></Dialog.Close
				>
			</div>

			<label
				class={[
					buttonClasses('secondary', 'sm'),
					'cursor-pointer self-start focus-within:outline-2'
				]}
			>
				<UploadIcon aria-hidden="true" />
				<span>{uploading ? 'Uploading…' : 'Upload image'}</span>
				<input
					type="file"
					class="sr-only"
					accept={DOWNSCALE_TYPES.join(',')}
					aria-label="Upload image"
					disabled={uploading}
					onchange={upload}
				/>
			</label>

			{#if media === null || (media.loading && media.current === undefined)}
				<p class="text-sm text-muted">Loading the library…</p>
			{:else if media.error}
				<p role="alert" class="text-sm text-red-500">The media library could not be loaded.</p>
			{:else if (media.current ?? []).length === 0}
				<p class="text-sm text-muted">No images yet. Upload one to start.</p>
			{:else}
				<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" aria-label="Images">
					{#each media.current ?? [] as item (item.assetId)}
						<li>
							<button
								type="button"
								class="group flex w-full flex-col gap-2 rounded-lg border border-border bg-surface-2 p-2 text-left hover:border-accent focus-visible:border-accent"
								aria-label={`Choose ${item.originalName}`}
								onclick={() => pick(item.assetId)}
							>
								{#if item.thumbSrc}
									<img
										src={item.thumbSrc}
										alt=""
										width={item.width ?? undefined}
										height={item.height ?? undefined}
										loading="lazy"
										class="aspect-square w-full rounded-md object-cover"
									/>
								{/if}
								<span class="truncate text-xs text-muted">{item.originalName}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
