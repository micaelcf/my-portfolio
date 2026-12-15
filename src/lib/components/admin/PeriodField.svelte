<!--
	Start and end months (`YYYY-MM`); "Present" stores `end: null`. An end before the start is
	flagged inline, with the same rule the publish gate applies.
-->
<script lang="ts">
	import { endsBeforeStart } from '#lib/content/completeness.ts';
	import type { Period } from '#lib/content/docs.ts';
	import TextField from './TextField.svelte';

	let { value = $bindable(), path }: { value: Period; path: string } = $props();

	const MONTH_HINT = 'YYYY-MM';
	const outOfOrder = $derived(endsBeforeStart(value));
	const errorId = $derived(`field-${path}-order`);
</script>

<fieldset class="grid gap-2">
	<legend class="mb-1 text-sm font-medium text-fg">Period</legend>
	<div class="grid items-end gap-3 sm:grid-cols-3">
		<TextField
			id={`field-${path}-start`}
			label="Start"
			bind:value={() => value.start, (next) => (value.start = next ?? '')}
			placeholder={MONTH_HINT}
			inputmode="numeric"
		/>
		<label class="flex h-10 items-center gap-2 text-sm text-fg">
			<input
				type="checkbox"
				checked={value.end === null}
				onchange={(event) => (value.end = event.currentTarget.checked ? null : '')}
			/>
			Present
		</label>
		{#if value.end !== null}
			<TextField
				id={`field-${path}-end`}
				label="End"
				bind:value={() => value.end, (next) => (value.end = next ?? '')}
				placeholder={MONTH_HINT}
				inputmode="numeric"
				aria-invalid={outOfOrder}
				aria-describedby={outOfOrder ? errorId : undefined}
			/>
		{/if}
	</div>
	{#if outOfOrder}
		<p id={errorId} role="alert" class="text-sm text-red-700 dark:text-red-400">
			End is before start
		</p>
	{/if}
</fieldset>
