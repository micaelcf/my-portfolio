<!--
	One experience: period, title · company, location · work mode, summary, highlights, stack and
	the case studies built in the role. Its outline is a goo target (`data-goo="ring"`): the blob
	cursor's liquid bridges to its border.
-->
<script lang="ts">
	import type { ExperienceVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import LocationIcon from '~icons/mingcute/location-line';
	import Picture from './Picture.svelte';
	import Period from './Period.svelte';
	import { workModeLabel } from './labels.svelte.ts';
	import { pageHref } from './links.ts';

	let { vm, locale }: { vm: ExperienceVM; locale: Locale } = $props();

	const uid = $props.id();
</script>

<article
	class="grid gap-3 rounded-xl border border-transparent p-4 transition-colors duration-200 hover:border-border hover:bg-surface sm:grid-cols-[9rem_1fr] sm:gap-6 sm:p-5"
	data-goo="ring"
>
	<Period period={vm.period} class="pt-1 font-mono text-xs text-faint" />
	<div class="grid gap-2">
		<h3 class="flex flex-wrap items-center gap-x-2 text-lg font-medium text-fg">
			{#if vm.logo}
				<!-- A light tile keeps dark and transparent logos readable in both themes. -->
				<Picture
					image={vm.logo}
					sizes="1.75rem"
					class="size-7 rounded-md bg-white object-contain p-0.5 ring-1 ring-border"
				/>
			{/if}
			<span>{vm.title}</span>
			<span aria-hidden="true" class="text-faint">·</span>
			<span class="text-accent">{vm.company}</span>
		</h3>
		<p class="flex flex-wrap items-center gap-x-1.5 text-sm text-faint">
			<LocationIcon aria-hidden="true" />
			<span>{vm.location}</span>
			<span aria-hidden="true">·</span>
			<span>{workModeLabel(vm.workMode)}</span>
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
				<!-- Index keys: a tech saved twice must not crash the page. -->
				{#each vm.stack as tech, i (i)}
					<Chip>{tech}</Chip>
				{/each}
			</div>
		{/if}
		{#if vm.caseStudies.length > 0}
			<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1 text-sm" data-case-studies>
				<span id={`${uid}-case-studies`} class="text-faint">Case studies</span>
				<ul aria-labelledby={`${uid}-case-studies`} class="flex flex-wrap gap-x-4 gap-y-1">
					{#each vm.caseStudies as study (study.slug)}
						<li>
							<a
								href={pageHref({ route: 'project', slug: study.slug }, locale)}
								class="inline-flex items-center gap-1 font-medium text-accent underline-offset-4 hover:underline"
								><span>{study.title}</span><ArrowRightIcon aria-hidden="true" /></a
							>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</div>
</article>
