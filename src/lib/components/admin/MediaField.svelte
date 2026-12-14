<!--
	A single `MediaRef | null` (cover, avatar, logo): pick from the library, remove, and alt text
	in both locales.
-->
<script lang="ts">
	import type { MediaRef } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import LocalizedField from './LocalizedField.svelte';
	import MediaPicker from './MediaPicker.svelte';

	interface Props {
		value: MediaRef | null;
		label: string;
		path: string;
	}

	let { value = $bindable(), label, path }: Props = $props();

	let pickerOpen = $state(false);
	const resolved = $derived(value ? resolveMedia({ ids: [value.assetId] }) : null);
	const thumb = $derived(value ? resolved?.current?.[value.assetId]?.fallback : undefined);

	function pick(assetId: string) {
		value = { assetId, alt: value?.alt ?? { en: '', 'pt-BR': '' } };
	}
</script>

<fieldset class="grid gap-3 rounded-lg border border-border p-4" data-path={path}>
	<legend class="px-1 text-sm font-medium text-fg">{label}</legend>
	<div class="flex flex-wrap items-center gap-4">
		{#if value}
			{#if thumb}
				<img
					src={thumb}
					alt=""
					class="size-20 rounded-md border border-border object-cover"
					data-asset-id={value.assetId}
				/>
			{:else}
				<span
					class="grid size-20 place-items-center rounded-md border border-dashed border-border text-xs text-muted"
					data-asset-id={value.assetId}>No preview</span
				>
			{/if}
		{:else}
			<p class="text-sm text-muted">None</p>
		{/if}
		<div class="flex gap-2">
			<Button variant="secondary" size="sm" onclick={() => (pickerOpen = true)}
				>{value ? `Change ${label.toLowerCase()}` : `Choose ${label.toLowerCase()}`}</Button
			>
			{#if value}
				<Button variant="ghost" size="sm" onclick={() => (value = null)}>Remove</Button>
			{/if}
		</div>
	</div>
	{#if value}
		<LocalizedField bind:value={value.alt} label={`${label} alt text`} path={`${path}.alt`} />
	{/if}
</fieldset>

<MediaPicker bind:open={pickerOpen} title={`Choose ${label.toLowerCase()}`} onpick={pick} />
