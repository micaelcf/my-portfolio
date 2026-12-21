<!--
	Project card linking to its case study. View-transition names are assigned at click time only
	(never statically: a project listed twice would duplicate them and abort the transition).
-->
<script lang="ts">
	import type { ProjectCardVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import CalendarIcon from '~icons/mingcute/calendar-line';
	import LockIcon from '~icons/mingcute/lock-line';
	import { pageHref } from './links.ts';
	import Period from './Period.svelte';
	import Picture from './Picture.svelte';

	interface Props {
		vm: ProjectCardVM;
		locale: Locale;
		/** Title heading level: 3 under a section `h2` (home), 2 directly under the page `h1`. */
		headingLevel?: 2 | 3;
		/** Above-the-fold card (the first on /projects, its LCP): cover loads eagerly, high priority. */
		eager?: boolean;
	}

	let { vm, locale, headingLevel = 3, eager = false }: Props = $props();

	function nameForMorph(event: MouseEvent & { currentTarget: HTMLAnchorElement }) {
		if (event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const card = event.currentTarget;
		const title = card.querySelector<HTMLElement>('[data-morph="title"]');
		const cover = card.querySelector<HTMLElement>('[data-morph="cover"]');
		if (title) title.style.viewTransitionName = 'cs-title';
		if (cover && vm.cover) cover.style.viewTransitionName = 'cs-cover';
	}
</script>

<a
	href={pageHref({ route: 'project', slug: vm.slug }, locale)}
	class="group grid gap-4 rounded-2xl border border-border bg-surface p-3 transition-colors duration-200 hover:border-accent/50 sm:grid-cols-[11rem_1fr] sm:gap-5"
	data-project-card={vm.slug}
	data-goo="ring"
	onclick={nameForMorph}
>
	<!-- Single column below `sm`: the cover spans the card, inside the pages' 1.25rem side padding
	     and the card's 0.75rem padding (+1px border): 100vw - 4rem. -->
	<div
		data-morph="cover"
		class={[
			'thumb aspect-[4/3] overflow-hidden rounded-xl bg-surface-2',
			{ confidential: vm.confidential }
		]}
	>
		{#if vm.cover}
			<Picture
				image={vm.cover}
				sizes="(min-width: 40rem) 11rem, calc(100vw - 4rem)"
				{eager}
				class="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
			/>
		{/if}
	</div>
	<div class="grid content-start gap-2 p-1">
		<div class="flex flex-wrap items-center gap-2 font-mono text-xs text-faint">
			<span class="inline-flex items-center gap-1.5">
				<CalendarIcon aria-hidden="true" />
				<Period period={vm.period} />
			</span>
			{#if vm.confidential}
				<Chip class="gap-1"><LockIcon aria-hidden="true" /><span>Confidential</span></Chip>
			{/if}
		</div>
		<svelte:element
			this={`h${headingLevel}`}
			class="flex items-center gap-2 text-lg font-medium text-fg group-hover:text-accent"
		>
			<span data-morph="title" class="inline-block">{vm.title}</span>
			<ArrowRightIcon
				aria-hidden="true"
				class="shrink-0 -translate-x-1 opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none"
			/>
		</svelte:element>
		<p class="text-sm text-muted">{vm.pitch}</p>
		<p class="text-xs text-faint">
			<span>{vm.role}</span>{#if vm.company}<span class="mx-1.5" aria-hidden="true">·</span><span
					>{vm.company}</span
				>{/if}
		</p>
		{#if vm.stack.length > 0}
			<div class="flex flex-wrap gap-1.5 pt-1">
				<!-- Index keys: a tech saved twice must not crash the page. -->
				{#each vm.stack as tech, i (i)}
					<Chip>{tech}</Chip>
				{/each}
			</div>
		{/if}
	</div>
</a>

<style>
	.thumb:not(:has(img)) {
		background:
			radial-gradient(
				circle at 30% 30%,
				color-mix(in srgb, var(--accent) 45%, transparent),
				transparent 55%
			),
			radial-gradient(
				circle at 75% 70%,
				color-mix(in srgb, var(--accent-2) 40%, transparent),
				transparent 55%
			),
			var(--surface-2);
	}

	.thumb.confidential:not(:has(img)) {
		background:
			repeating-linear-gradient(
				135deg,
				transparent 0 12px,
				color-mix(in srgb, var(--fg) 7%, transparent) 12px 13px
			),
			var(--surface-2);
	}
</style>
