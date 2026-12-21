<!--
	Home hero (P2 H1): availability pill, the greeting with a letter spring on the name, headline,
	CTAs, and the living blob portrait over a fixed-size slot. As the hero scrolls away the dock
	controller springs the portrait and, staggered, each letter of the name onto the left column,
	with transforms only, so docking never shifts layout. The Now strip forms its bottom edge; the
	flight passes behind it, so nothing ever covers the status or the metrics. On a phone the hero
	is compact enough that the portrait, the name and the strip's first row show without scrolling.
-->
<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import type { HomeVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import Pill from '#lib/components/ui/Pill.svelte';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import { magnetic } from '#lib/motion/magnetic.ts';
	import { finePointerQuery, reducedMotionQuery } from '#lib/motion/preferences.ts';
	import NowStrip from './NowStrip.svelte';
	import Portrait from './Portrait.svelte';
	import { whenIdle } from './idle.ts';
	import ArrowDownIcon from '~icons/mingcute/arrow-down-line';
	import MailIcon from '~icons/mingcute/mail-line';

	interface Props {
		vm: HomeVM;
		locale: Locale;
		/** Portrait docked: settle the blob into a circle. */
		settled?: boolean;
		/** Pause the letter spring (dock mid-transition). */
		springPaused?: boolean;
	}

	let { vm, locale, settled = false, springPaused = false }: Props = $props();

	const greeting = $derived(`Hi, I'm ${vm.profile.name}.`);
	const nameWords = $derived(vm.profile.name.split(/\s+/).filter((word) => word.length > 0));

	type SpringComponent = Component<{ text: string; as?: 'span'; paused?: boolean }>;
	let Spring = $state<SpringComponent>();

	// The server HTML carries the greeting once, as plain text (crawlers, no-JS). Once mounted the
	// name splits into letters (the dock flies them, the spring pushes them): the h1 then takes the
	// greeting as its accessible name and the letters are hidden from assistive tech.
	let split = $state(false);
	onMount(() => {
		split = true;
	});

	// RF-054: only the name springs. The effect is its own chunk, loaded after idle and only where
	// it can run (fine pointer, no reduced motion). Until then the client letters (same structure
	// and metrics as LetterSpring's) stay as they are, so the swap never shifts layout.
	$effect(() => {
		if (Spring || !finePointerQuery.current || reducedMotionQuery.current) return;
		let cancelled = false;
		const cancel = whenIdle(() => {
			void import('#lib/motion/LetterSpring.svelte').then((module) => {
				if (!cancelled) Spring = module.default;
			});
		});
		return () => {
			cancelled = true;
			cancel();
		};
	});
</script>

<section class="hero relative flex min-h-[calc(100svh-4rem)] flex-col" data-hero>
	<div
		class="mx-auto grid w-full max-w-310 flex-1 items-center gap-5 px-5 py-5 sm:gap-8 sm:px-8 sm:py-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12 lg:py-12"
	>
		<div class="order-2 grid justify-items-start gap-5 sm:gap-6 lg:order-1">
			{#if vm.profile.availability}
				<Pill tone="accent">{vm.profile.availability}</Pill>
			{/if}
			<div>
				<!-- `[data-hero-name]` stays the same element across the split (the dock holds it). The
					 full stop sits inside the last word's nowrap box, so it never wraps alone while a long
					 name still wraps between words; it is no `.letter` (or, in the spring, the one past the
					 aside's letters), so it never flies. -->
				<h1
					aria-label={split ? greeting : undefined}
					class="text-[clamp(2.6rem,7vw,5.75rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-fg"
				>
					<span aria-hidden={split ? 'true' : undefined}
						>Hi, I'm <span class="name" data-hero-name
							>{#if Spring}<Spring
									as="span"
									text={`${vm.profile.name}.`}
									paused={springPaused}
								/>{:else if split}{#each nameWords as word, w (w)}{#if w > 0}{' '}{/if}<span
										class="word"
										>{#each [...word] as char, c (c)}<span class="letter">{char}</span
											>{/each}{#if w === nameWords.length - 1}.{/if}</span
									>{/each}{:else}{vm.profile.name}.{/if}</span
						></span
					>
				</h1>
			</div>
			<p class="max-w-xl text-lg text-pretty text-muted sm:text-xl" data-hero-headline>
				{vm.profile.headline}
			</p>
			<!-- Medium and tight on a phone so both stay on one row down to 320 px; large from `sm` up. -->
			<div
				class="flex flex-wrap gap-2 sm:gap-3 max-sm:[&>a]:gap-1.5 max-sm:[&>a]:px-3 sm:[&>a]:h-12 sm:[&>a]:px-6 sm:[&>a]:text-base"
			>
				<a href="#work" class={buttonClasses('primary', 'md')} data-goo use:magnetic>
					<span>See the work</span>
					<ArrowDownIcon aria-hidden="true" />
				</a>
				<a href="#contact" class={buttonClasses('secondary', 'md')} use:magnetic>
					<MailIcon aria-hidden="true" />
					<span>Get in touch</span>
				</a>
			</div>
		</div>

		<div
			class="stage relative order-1 aspect-square w-full max-w-56 justify-self-center sm:max-w-72 lg:order-2 lg:max-w-md"
		>
			<span class="slot" data-hero-slot aria-hidden="true"></span>
			<div class="slot portrait" data-dock-portrait>
				<Portrait
					portrait={vm.profile.portrait}
					name={vm.profile.name}
					sizes="(min-width: 64rem) 28rem, (min-width: 40rem) 18rem, 14rem"
					{settled}
				/>
			</div>
		</div>
	</div>

	<!-- Opaque and above the flying portrait and letters (z 30/31): the flight passes behind it. -->
	<div class="relative z-32 mx-auto w-full max-w-310 bg-bg">
		<NowStrip
			now={vm.now}
			location={vm.profile.location}
			timezone={vm.profile.timezone}
			availability={vm.profile.availability}
			resumeLocales={vm.resumeLocales}
			stats={vm.stats}
			{locale}
		/>
	</div>
</section>

<style>
	/* Mirrors LetterSpring's word/letter metrics so the post-idle swap is pixel-identical. */
	.name .word {
		display: inline-block;
		white-space: nowrap;
	}

	.name .letter {
		display: inline-block;
	}

	/* The dock flies these letters (`translate` + `scale`, composed with the spring's `transform`)
	   onto the aside name: keep them above the aside, the content and the portrait. */
	.name :global(.letter) {
		position: relative;
		z-index: 31;
	}

	.slot {
		position: absolute;
		inset: 10%;
	}

	.portrait {
		z-index: 30;
		transform-origin: 0 0;
		will-change: transform;
	}
</style>
