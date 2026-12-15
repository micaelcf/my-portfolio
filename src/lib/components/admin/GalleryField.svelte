<!-- An ordered list of images (project gallery), each with alt text in both locales. -->
<script lang="ts">
	import type { MediaRef } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import ArrowDownIcon from '~icons/mingcute/arrow-down-line';
	import ArrowUpIcon from '~icons/mingcute/arrow-up-line';
	import CloseIcon from '~icons/mingcute/close-line';
	import ImagePlusIcon from '~icons/mingcute/image-plus-line';
	import LocalizedField from './LocalizedField.svelte';
	import MediaPicker from './MediaPicker.svelte';

	let { value = $bindable(), path }: { value: MediaRef[]; path: string } = $props();

	let pickerOpen = $state(false);
	const resolved = $derived(
		value.length > 0 ? resolveMedia({ ids: value.map((ref) => ref.assetId) }) : null
	);

	function move(from: number, to: number) {
		const next = [...value];
		const [item] = next.splice(from, 1);
		next.splice(to, 0, item);
		value = next;
	}
</script>

<fieldset class="grid gap-3 rounded-lg border border-border p-4" data-path={path}>
	<legend class="px-1 text-sm font-medium text-fg">Gallery</legend>
	<!-- Keyed by the row object, so a row's field state (a pending translation) follows it. -->
	{#each value as ref, i (ref)}
		{@const thumb = resolved?.current?.[ref.assetId]?.fallback}
		<div class="grid gap-3 border-b border-border pb-3 last:border-b-0">
			<div class="flex flex-wrap items-center gap-3">
				{#if thumb}
					<img src={thumb} alt="" class="size-16 rounded-md border border-border object-cover" />
				{/if}
				<span class="text-sm text-muted">Image {i + 1}</span>
				<div class="ml-auto flex gap-1">
					<Button
						variant="ghost"
						size="sm"
						aria-label={`Move image ${i + 1} up`}
						disabled={i === 0}
						onclick={() => move(i, i - 1)}><ArrowUpIcon aria-hidden="true" /></Button
					>
					<Button
						variant="ghost"
						size="sm"
						aria-label={`Move image ${i + 1} down`}
						disabled={i === value.length - 1}
						onclick={() => move(i, i + 1)}><ArrowDownIcon aria-hidden="true" /></Button
					>
					<Button
						variant="ghost"
						size="sm"
						aria-label={`Remove image ${i + 1}`}
						onclick={() => (value = value.filter((_, j) => j !== i))}
						><CloseIcon aria-hidden="true" /><span>Remove</span></Button
					>
				</div>
			</div>
			<LocalizedField
				bind:value={ref.alt}
				label={`Image ${i + 1} alt text`}
				path={`${path}.${i}.alt`}
			/>
		</div>
	{/each}
	<Button variant="secondary" size="sm" class="self-start" onclick={() => (pickerOpen = true)}
		><ImagePlusIcon aria-hidden="true" /><span>Add image</span></Button
	>
</fieldset>

<MediaPicker
	bind:open={pickerOpen}
	title="Add a gallery image"
	onpick={(assetId) => (value = [...value, { assetId, alt: { en: '', 'pt-BR': '' } }])}
/>
