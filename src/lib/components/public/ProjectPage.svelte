<!--
	Case study, rendered from its view model only (Q20 seam): the public route and the backoffice
	live preview both render this component. No loads, no route state. The header carries the
	`cs-title` / `cs-cover` view-transition names the clicked project card takes on (motion.md).
	Images run wider than the text column, so their detail reads larger, and every one (cover, body,
	gallery) opens the image viewer, a lazy chunk fetched when a pointer or focus first reaches one.
	The public route passes a `byline` (author and update date) the preview has no data for.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ProjectPageVM } from '#lib/content/view-models.ts';
	import type Lightbox from '#lib/components/ui/Lightbox.svelte';
	import Prose from '#lib/components/Prose.svelte';
	import Chip from '#lib/components/ui/Chip.svelte';
	import { readZoomImage, type LightboxImage } from '#lib/components/ui/lightbox.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import CalendarIcon from '~icons/mingcute/calendar-line';
	import CodeIcon from '~icons/mingcute/code-line';
	import GitBranchIcon from '~icons/mingcute/git-branch-line';
	import GlobeIcon from '~icons/mingcute/globe-line';
	import LockIcon from '~icons/mingcute/lock-line';
	import UserIcon from '~icons/mingcute/user-3-line';
	import ZoomInIcon from '~icons/mingcute/zoom-in-line';
	import Period from './Period.svelte';
	import Picture from './Picture.svelte';

	let { vm, byline }: { vm: ProjectPageVM; byline?: Snippet } = $props();

	const hasLinks = $derived(vm.links.live !== null || vm.links.repo !== null);
	const MEDIA_SIZES = '(min-width: 68rem) 64rem, 100vw';

	let Viewer = $state<typeof Lightbox>();
	let viewer = $state<{
		images: LightboxImage[];
		triggers: HTMLElement[];
		index: number;
		from: DOMRect | undefined;
	} | null>(null);

	/**
	 * Every `[data-zoom]` image opens the viewer, which pages through all of them in page order. A
	 * pointer or focus reaching one already fetches the viewer chunk.
	 */
	function zoomable(article: HTMLElement) {
		/** The latest click: a click still waiting for its image gives up once a newer one came. */
		let latest = 0;

		async function handle(event: Event) {
			const clicked =
				event.target instanceof Element ? event.target.closest<HTMLElement>('[data-zoom]') : null;
			if (!clicked) return;
			const load = import('#lib/components/ui/Lightbox.svelte');
			if (event.type !== 'click') return;
			const ticket = ++latest;
			// A plain body image (no stored size) clicked before its lazy load finished has no size
			// yet: open once it loads. A broken one never gets a size and never opens.
			const clickedImg = clicked.querySelector('img');
			if (clickedImg && !readZoomImage(clicked)) {
				const { promise, resolve } = Promise.withResolvers<void>();
				clickedImg.addEventListener('load', () => resolve(), { once: true });
				clickedImg.addEventListener('error', () => resolve(), { once: true });
				await promise;
				if (ticket !== latest) return;
			}
			const entries = [...article.querySelectorAll<HTMLElement>('[data-zoom]')].flatMap(
				(trigger) => {
					const image = readZoomImage(trigger);
					return image ? [{ trigger, image }] : [];
				}
			);
			const index = entries.findIndex((entry) => entry.trigger === clicked);
			if (index < 0) return;
			const from = (clickedImg ?? clicked.querySelector('svg'))?.getBoundingClientRect();
			Viewer ??= (await load).default;
			if (ticket !== latest) return;
			viewer = {
				images: entries.map((entry) => entry.image),
				triggers: entries.map((entry) => entry.trigger),
				index,
				from
			};
		}

		const events = ['pointerover', 'focusin', 'click'];
		for (const type of events) article.addEventListener(type, handle);
		return () => {
			for (const type of events) article.removeEventListener(type, handle);
		};
	}

	/** Back on the page, focus lands on the image the viewer showed last. */
	function closeViewer(index: number) {
		const trigger = viewer?.triggers[index];
		viewer = null;
		trigger?.focus();
	}
</script>

{#snippet zoomHint()}
	<span
		class="pointer-events-none absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
		aria-hidden="true"><ZoomInIcon /></span
	>
{/snippet}

<article class="case-study mx-auto w-full max-w-5xl" {@attach zoomable}>
	<header class="mx-auto grid w-full max-w-3xl gap-5">
		<div
			class="flex flex-wrap items-center gap-3 font-mono text-xs tracking-widest text-muted uppercase"
		>
			<span class="inline-flex items-center gap-1.5">
				<CalendarIcon aria-hidden="true" />
				<Period period={vm.period} />
			</span>
			{#if vm.confidential}
				<Chip class="gap-1 tracking-normal normal-case"
					><LockIcon aria-hidden="true" /><span>Confidential</span></Chip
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
		{@render byline?.()}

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
						{#each vm.stack as tech, i (i)}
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
					This work is under NDA, so internal details stay out and there are no public links.
				</span>
			</p>
		{/if}
	</header>

	{#if vm.cover}
		<button
			type="button"
			class="group relative mt-10 block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border"
			style:view-transition-name="cs-cover"
			data-zoom
			aria-haspopup="dialog"
		>
			<Picture image={vm.cover} sizes={MEDIA_SIZES} eager class="block h-auto w-full" />
			{@render zoomHint()}
		</button>
	{/if}

	{#if vm.metrics.length > 0}
		<ul class="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
			{#each vm.metrics as metric, i (i)}
				<li class="rounded-xl border border-border bg-surface p-4">
					<span class="block text-3xl font-semibold tracking-tight text-accent">{metric.value}</span
					>
					<span class="mt-1 block text-sm text-muted">{metric.label}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<Prose html={vm.bodyHtml} class="mx-auto mt-10 max-w-3xl" />

	{#if vm.gallery.length > 0}
		<div class="mt-14 grid gap-10">
			{#each vm.gallery as image, i (i)}
				<figure class="grid gap-3">
					<button
						type="button"
						class="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border"
						data-zoom
						aria-haspopup="dialog"
					>
						<Picture {image} sizes={MEDIA_SIZES} class="block h-auto w-full" />
						{@render zoomHint()}
					</button>
					{#if image.alt}
						<figcaption class="mx-auto w-full max-w-3xl text-sm text-pretty text-muted">
							{image.alt}
						</figcaption>
					{/if}
				</figure>
			{/each}
		</div>
	{/if}
</article>

{#if Viewer && viewer}
	<Viewer
		images={viewer.images}
		bind:index={viewer.index}
		from={viewer.from}
		onclose={closeViewer}
	/>
{/if}

<style>
	/* A `wide` visual spans the article, not the text column, wherever the article renders. */
	.case-study {
		container-type: inline-size;
	}

	.case-study :global(.prose .visual.wide) {
		width: 100cqi;
		margin-inline: calc((100% - 100cqi) / 2);
	}

	/* Body images (Markdown): the button only wraps the image, keeping its rounded edge. */
	.case-study :global(.prose [data-zoom]:has(> img, > picture)) {
		cursor: zoom-in;
		display: inline-block;
		max-width: 100%;
		vertical-align: top;
		border-radius: var(--radius-lg);
	}

	.case-study :global(.prose [data-zoom] img) {
		display: block;
	}
</style>
