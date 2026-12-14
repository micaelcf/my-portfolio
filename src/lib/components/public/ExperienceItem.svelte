<!-- One experience: period, title · company, location · work mode, summary, highlights, stack. -->
<script lang="ts">
	import type { ExperienceVM } from '#lib/content/view-models.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import Picture from './Picture.svelte';
	import Period from './Period.svelte';
	import { workModeLabel } from './labels.svelte.ts';

	let { vm }: { vm: ExperienceVM } = $props();
</script>

<article
	class="grid gap-3 rounded-xl border border-transparent p-4 transition-colors duration-200 hover:border-border hover:bg-surface sm:grid-cols-[9rem_1fr] sm:gap-6 sm:p-5"
>
	<Period period={vm.period} class="pt-1 font-mono text-xs text-faint" />
	<div class="grid gap-2">
		<h3 class="flex flex-wrap items-center gap-x-2 text-lg font-medium text-fg">
			{#if vm.logo}
				<Picture image={vm.logo} sizes="1.5rem" class="size-6 rounded object-contain" />
			{/if}
			<span>{vm.title}</span>
			<span aria-hidden="true" class="text-faint">·</span>
			<span class="text-accent">{vm.company}</span>
		</h3>
		<p class="text-sm text-faint">
			<span>{vm.location}</span> · <span>{workModeLabel(vm.workMode)}</span>
		</p>
		<p class="text-muted">{vm.summary}</p>
		{#if vm.highlights.length > 0}
			<ul class="grid list-disc gap-1 pl-5 text-sm text-muted marker:text-accent">
				{#each vm.highlights as highlight, i (i)}
					<li>{highlight}</li>
				{/each}
			</ul>
		{/if}
		{#if vm.stack.length > 0}
			<div class="flex flex-wrap gap-1.5 pt-1">
				{#each vm.stack as tech (tech)}
					<Chip>{tech}</Chip>
				{/each}
			</div>
		{/if}
	</div>
</article>
