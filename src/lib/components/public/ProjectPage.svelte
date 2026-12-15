<!--
	Case study, rendered from its view model only (Q20 seam): the public route and the backoffice
	live preview both render this component. No loads, no route state. The header carries the
	`cs-title` / `cs-cover` view-transition names the clicked project card takes on (motion.md).
-->
<script lang="ts">
	import type { ProjectPageVM } from '#lib/content/view-models.ts';
	import Prose from '#lib/components/Prose.svelte';
	import Chip from '#lib/components/ui/Chip.svelte';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import CalendarIcon from '~icons/mingcute/calendar-line';
	import CodeIcon from '~icons/mingcute/code-line';
	import GitBranchIcon from '~icons/mingcute/git-branch-line';
	import GlobeIcon from '~icons/mingcute/globe-line';
	import LockIcon from '~icons/mingcute/lock-line';
	import UserIcon from '~icons/mingcute/user-3-line';
	import Period from './Period.svelte';
	import Picture from './Picture.svelte';

	let { vm }: { vm: ProjectPageVM } = $props();

	const hasLinks = $derived(vm.links.live !== null || vm.links.repo !== null);
</script>

<article class="mx-auto w-full max-w-3xl">
	<header class="grid gap-5">
		<div
			class="flex flex-wrap items-center gap-3 font-mono text-xs tracking-widest text-muted uppercase"
		>
			<span class="inline-flex items-center gap-1.5">
				<CalendarIcon aria-hidden="true" />
				<Period period={vm.period} />
			</span>
			{#if vm.confidential}
				<span
					class="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 tracking-normal normal-case"
					><LockIcon aria-hidden="true" /><span>Confidential</span></span
				>
			{/if}
		</div>
		<h1
			class="text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl"
			style:view-transition-name="cs-title"
		>
			{vm.title}
		</h1>
		<p class="text-lg text-pretty text-muted sm:text-xl">{vm.pitch}</p>

		<dl class="grid gap-4 border-y border-border py-5 text-sm sm:grid-cols-2">
			<div class="grid gap-1">
				<dt class="inline-flex items-center gap-1.5 text-faint">
					<UserIcon aria-hidden="true" /><span>Role</span>
				</dt>
				<dd class="text-fg">{vm.role}</dd>
			</div>
			{#if vm.company}
				<div class="grid gap-1">
					<dt class="inline-flex items-center gap-1.5 text-faint">
						<BriefcaseIcon aria-hidden="true" /><span>Company</span>
					</dt>
					<dd class="text-fg">{vm.company}</dd>
				</div>
			{/if}
			{#if vm.stack.length > 0}
				<div class="grid gap-2 sm:col-span-2">
					<dt class="inline-flex items-center gap-1.5 text-faint">
						<CodeIcon aria-hidden="true" /><span>Stack</span>
					</dt>
					<dd class="flex flex-wrap gap-1.5">
						{#each vm.stack as tech (tech)}
							<Chip>{tech}</Chip>
						{/each}
					</dd>
				</div>
			{/if}
		</dl>

		{#if hasLinks}
			<div class="flex flex-wrap gap-4 text-sm">
				{#if vm.links.live}
					<a
						class="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline"
						href={vm.links.live}
						rel="external noopener noreferrer"
						target="_blank"
						><GlobeIcon aria-hidden="true" /><span>Live site</span><ArrowRightUpIcon
							aria-hidden="true"
							class="opacity-60"
						/></a
					>
				{/if}
				{#if vm.links.repo}
					<a
						class="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline"
						href={vm.links.repo}
						rel="external noopener noreferrer"
						target="_blank"
						><GitBranchIcon aria-hidden="true" /><span>Source code</span><ArrowRightUpIcon
							aria-hidden="true"
							class="opacity-60"
						/></a
					>
				{/if}
			</div>
		{/if}
		{#if vm.confidential}
			<p class="flex items-start gap-2 text-sm text-muted">
				<LockIcon aria-hidden="true" class="mt-0.5 shrink-0" />
				<span>
					This work is under NDA, so names and details are anonymized and there are no public links.
				</span>
			</p>
		{/if}
	</header>

	{#if vm.cover}
		<div
			class="mt-10 overflow-hidden rounded-2xl border border-border bg-surface"
			style:view-transition-name="cs-cover"
		>
			<Picture
				image={vm.cover}
				sizes="(min-width: 48rem) 48rem, 100vw"
				eager
				class="block h-auto w-full"
			/>
		</div>
	{/if}

	{#if vm.metrics.length > 0}
		<ul class="mt-10 grid gap-4 sm:grid-cols-3">
			{#each vm.metrics as metric, i (i)}
				<li class="rounded-xl border border-border bg-surface p-4">
					<span class="block text-3xl font-semibold tracking-tight text-accent">{metric.value}</span
					>
					<span class="mt-1 block text-sm text-muted">{metric.label}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<Prose html={vm.bodyHtml} class="mt-10" />

	{#if vm.gallery.length > 0}
		<div class="mt-12 grid gap-6">
			{#each vm.gallery as image, i (i)}
				<figure class="overflow-hidden rounded-2xl border border-border bg-surface">
					<Picture {image} sizes="(min-width: 48rem) 48rem, 100vw" class="block h-auto w-full" />
					{#if image.alt}
						<figcaption class="px-4 py-3 text-sm text-muted">{image.alt}</figcaption>
					{/if}
				</figure>
			{/each}
		</div>
	{/if}
</article>
