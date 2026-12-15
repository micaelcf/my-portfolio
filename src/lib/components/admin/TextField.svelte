<!--
	Labelled single-line field for a shared (non-localized) value. `nullable`: an empty input
	stores `null` (optional URLs and months), otherwise the string as typed.
-->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Input from '#lib/components/ui/Input.svelte';

	interface Props extends Omit<HTMLInputAttributes, 'value'> {
		value: string | null;
		label: string;
		id: string;
		nullable?: boolean;
		hint?: string;
	}

	let {
		value = $bindable(),
		label,
		id,
		nullable = false,
		hint,
		'aria-describedby': describedBy,
		...rest
	}: Props = $props();

	// The caller's descriptions first, then the hint: neither replaces the other.
	const describedByIds = $derived(
		[describedBy, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="grid content-start gap-1.5">
	<label for={id} class="text-sm font-medium text-fg">{label}</label>
	<Input
		{id}
		{...rest}
		bind:value={
			() => value ?? '', (next: string) => (value = nullable && next.trim() === '' ? null : next)
		}
		aria-describedby={describedByIds}
	/>
	{#if hint}
		<p id={`${id}-hint`} class="text-xs text-muted">{hint}</p>
	{/if}
</div>
