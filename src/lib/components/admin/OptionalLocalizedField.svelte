<!-- An optional localized value: `null` until included, then complete in both locales. -->
<script lang="ts">
	import type { Localized } from '#lib/content/docs.ts';
	import LocalizedField from './LocalizedField.svelte';

	interface Props {
		value: Localized<string> | null;
		label: string;
		path: string;
		multiline?: boolean;
	}

	let { value = $bindable(), label, path, multiline = false }: Props = $props();
</script>

<div class="grid gap-2">
	<label class="flex items-center gap-2 text-sm text-fg">
		<input
			type="checkbox"
			checked={value !== null}
			onchange={(event) => (value = event.currentTarget.checked ? { en: '', 'pt-BR': '' } : null)}
		/>
		Include {label.toLowerCase()}
	</label>
	{#if value !== null}
		<LocalizedField bind:value {label} {path} {multiline} />
	{/if}
</div>
