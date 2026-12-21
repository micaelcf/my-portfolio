<!--
	Project card linking to its case study. The title link stretches over the whole card (its
	::after covers it), so the card reads and clicks as one link while the repo link, raised above
	that layer, stays a separate target: a link can't sit inside another link.
	View-transition names are assigned at click time only (never statically: a project listed twice
	would duplicate them and abort the transition).
-->
<script lang="ts">
	import type { ProjectCardVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import CalendarIcon from '~icons/mingcute/calendar-line';
	import GitBranchIcon from '~icons/mingcute/git-branch-line';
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
		const card = event.currentTarget.closest<HTMLElement>('[data-project-card]');
		if (!card) return;
		const title = card.querySelector<HTMLElement>('[data-morph="title"]');
		const cover = card.querySelector<HTMLElement>('[data-morph="cover"]');
		if (title) title.style.viewTransitionName = 'cs-title';
		if (cover && vm.cover) cover.style.viewTransitionName = 'cs-cover';
	}

	/**
	 * The stack chips sit above the stretched title link (they keep their own hover, which turns
	 * them into the cursor's liquid), so a click on them is passed on to the case-study link. A
	 * modifier click opens it in a new tab; a click that ends a text selection does nothing.
	 */
	function openCaseStudy(row: HTMLElement) {
		const onClick = (event: MouseEvent) => {
			if (event.defaultPrevented || event.button !== 0) return;
			if ((window.getSelection()?.toString() ?? '') !== '') return;
			const link = row
				.closest('[data-project-card]')
				?.querySelector<HTMLAnchorElement>('[data-card-link]');
			if (!link) return;
			if (event.metaKey || event.ctrlKey || event.shiftKey) {
				window.open(link.href, '_blank', 'noopener');
				return;
			}
			link.click();
		};
		row.addEventListener('click', onClick);
		return () => row.removeEventListener('click', onClick);
	}
</script>

<article
	class="group relative grid gap-4 rounded-2xl border border-border bg-surface p-3 outline-offset-2 transition-colors duration-200 hover:border-accent/50 has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-accent sm:grid-cols-[11rem_1fr] sm:gap-5"
	data-project-card={vm.slug}
	data-goo="ring"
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
			{#if vm.links.repo}
				<!-- Above the stretched title link, so it opens the repo instead of the case study. -->
				<a
					class="relative z-10 ml-auto inline-flex min-h-6 items-center gap-1.5 font-sans text-xs font-medium text-accent underline-offset-4 hover:underline"
					href={vm.links.repo}
					rel="external noopener noreferrer"
					target="_blank"
					data-repo-link
					aria-label={`Source code of ${vm.title}`}
					><GitBranchIcon aria-hidden="true" /><span>Source code</span><ArrowRightUpIcon
						aria-hidden="true"
						class="opacity-60"
					/></a
				>
			{/if}
		</div>
		<svelte:element
			this={`h${headingLevel}`}
			class="text-lg font-medium text-fg group-hover:text-accent"
		>
			<a
				href={pageHref({ route: 'project', slug: vm.slug }, locale)}
				class="flex items-center gap-2 outline-none after:absolute after:inset-0 after:rounded-2xl"
				data-card-link
				onclick={nameForMorph}
			>
				<span data-morph="title" class="inline-block">{vm.title}</span>
				<ArrowRightIcon
					aria-hidden="true"
					class="shrink-0 -translate-x-1 opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-has-[[data-card-link]:focus-visible]:translate-x-0 group-has-[[data-card-link]:focus-visible]:opacity-100 motion-reduce:transition-none"
				/>
			</a>
		</svelte:element>
		<p class="text-sm text-muted">{vm.pitch}</p>
		<p class="text-xs text-faint">
			<span>{vm.role}</span>{#if vm.company}<span class="mx-1.5" aria-hidden="true">·</span><span
					>{vm.company}</span
				>{/if}
		</p>
		{#if vm.stack.length > 0}
			<div class="flex flex-wrap gap-1.5 pt-1 [&_.chip]:cursor-pointer" {@attach openCaseStudy}>
				<!-- Index keys: a tech saved twice must not crash the page. -->
				{#each vm.stack as tech, i (i)}
					<Chip>{tech}</Chip>
				{/each}
			</div>
		{/if}
	</div>
</article>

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
