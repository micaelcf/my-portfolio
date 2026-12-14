<!--
	Home hero (P2 H1): availability pill, the greeting with a letter spring on the name, headline,
	CTAs, and the goo portrait over a fixed-size slot (the dock controller moves it with `transform`
	only, so docking never shifts layout). The Now strip forms its bottom edge.
-->
<script lang="ts">
	import type { HomeVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import Pill from '#lib/components/ui/Pill.svelte';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import LetterSpring from '#lib/motion/LetterSpring.svelte';
	import { magnetic } from '#lib/motion/magnetic.ts';
	import NowStrip from './NowStrip.svelte';
	import Portrait from './Portrait.svelte';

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
</script>

<section class="hero relative flex min-h-[calc(100svh-4rem)] flex-col" data-hero>
	<div
		class="mx-auto grid w-full max-w-310 flex-1 items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12 lg:py-12"
	>
		<div class="order-2 grid justify-items-start gap-6 lg:order-1">
			{#if vm.profile.availability}
				<Pill tone="accent">{vm.profile.availability}</Pill>
			{/if}
			<div data-cursor-zone>
				<LetterSpring
					text={greeting}
					paused={springPaused}
					class="text-[clamp(2.6rem,7vw,5.75rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-fg"
				/>
			</div>
			<p class="max-w-xl text-lg text-pretty text-muted sm:text-xl" data-hero-headline>
				{vm.profile.headline}
			</p>
			<div class="flex flex-wrap gap-3">
				<a href="#work" class={buttonClasses('primary', 'lg')} use:magnetic>
					See the work <span aria-hidden="true">→</span>
				</a>
				<a href="#contact" class={buttonClasses('secondary', 'lg')} use:magnetic>Get in touch</a>
			</div>
		</div>

		<div
			class="stage relative order-1 aspect-square w-full max-w-60 justify-self-center sm:max-w-72 lg:order-2 lg:max-w-md"
		>
			<span class="slot" data-hero-slot aria-hidden="true"></span>
			<div class="slot portrait" data-dock-portrait>
				<Portrait
					portrait={vm.profile.portrait}
					name={vm.profile.name}
					sizes="(min-width: 64rem) 28rem, (min-width: 40rem) 18rem, 15rem"
					{settled}
				/>
			</div>
		</div>
	</div>

	<div class="mx-auto w-full max-w-310">
		<NowStrip
			now={vm.now}
			location={vm.profile.location}
			timezone={vm.profile.timezone}
			availability={vm.profile.availability}
			resumeLocales={vm.resumeLocales}
			{locale}
		/>
	</div>
</section>

<style>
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
