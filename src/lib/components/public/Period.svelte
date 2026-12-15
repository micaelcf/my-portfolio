<!-- "Mar 2023 – Present": month labels come localized from the view model; `end: null` = present. -->
<script lang="ts">
	import type { PeriodVM } from '#lib/content/view-models.ts';

	let { period, class: className }: { period: PeriodVM; class?: string } = $props();
</script>

<span class={className}
	><time datetime={period.start.iso}>{period.start.label}</time> –
	{#if period.end}<time datetime={period.end.iso}>{period.end.label}</time>{:else}<span
			>Present</span
		>{/if}</span
>
