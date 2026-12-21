<!--
	Split view left column (RF-052): sticky full-height column on wide screens, a sticky top bar on
	narrow ones. Holds the fixed-size dock slot the portrait travels onto (with a static docked copy
	the dock hands over to on landing) and the name whose letters the hero name flies onto, the
	index with the scrollspy state (`aria-current`), résumé, GitHub and LinkedIn. Each index label is
	a goo target: the blob cursor's liquid flows behind its pill, which turns into that liquid on
	hover, like the toolkit chips.
-->
<script module lang="ts">
	export type SectionId = 'about' | 'experience' | 'work' | 'testimonials' | 'toolkit' | 'contact';
</script>

<script lang="ts">
	import type { ProfileVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import GithubIcon from '~icons/mingcute/github-line';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import TimeIcon from '~icons/mingcute/time-line';
	import LocalTime from './LocalTime.svelte';
	import Portrait from './Portrait.svelte';
	import ResumeLinks from './ResumeLinks.svelte';

	interface Props {
		profile: ProfileVM;
		resumeLocales: Locale[];
		locale: Locale;
		sections: { id: SectionId; label: string }[];
		/** Section currently in view (scrollspy), if any. */
		active: SectionId | null;
	}

	let { profile, resumeLocales, locale, sections, active }: Props = $props();

	const nameWords = $derived(profile.name.split(/\s+/).filter((word) => word.length > 0));
</script>

<aside
	class="aside sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-bg/90 px-5 py-3 backdrop-blur-md sm:px-8 lg:h-dvh lg:flex-col lg:items-stretch lg:gap-5 lg:border-0 lg:bg-transparent lg:px-0 lg:py-14 lg:backdrop-blur-none"
	data-home-aside
>
	<div class="flex min-w-0 items-center gap-3.5 lg:gap-5">
		<span class="dock-slot block size-13 shrink-0 lg:size-24" data-dock-slot aria-hidden="true">
			<Portrait
				portrait={profile.portrait}
				name={profile.name}
				sizes="(min-width: 64rem) 6rem, 3.25rem"
				docked
			/>
		</span>
		<p
			class="min-w-0 truncate text-xl font-semibold tracking-tight text-fg lg:text-4xl"
			data-aside-name
		>
			<span class="sr-only">{profile.name}</span><span aria-hidden="true"
				>{#each nameWords as word, w (w)}{#if w > 0}{' '}{/if}{#each [...word] as char, c (c)}<span
							data-aside-letter>{char}</span
						>{/each}{/each}</span
			>
		</p>
	</div>

	<p class="hidden max-w-sm text-muted lg:block" data-aside-headline>{profile.headline}</p>

	<nav aria-label="Sections" class="hidden lg:mt-4 lg:grid lg:justify-items-start lg:gap-1.5">
		{#each sections as section (section.id)}
			<a
				href={`#${section.id}`}
				aria-current={active === section.id ? 'true' : undefined}
				class="index-link flex items-center gap-2.5 font-mono text-xs tracking-[0.14em] text-faint uppercase transition-colors duration-200 hover:text-fg aria-[current=true]:text-fg"
			>
				<i aria-hidden="true"></i><span class="pill" data-goo>{section.label}</span>
			</a>
		{/each}
	</nav>

	<div class="hidden gap-3 lg:mt-auto lg:grid">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			{#if resumeLocales.length > 0}
				<span class="inline-flex items-center gap-2 text-muted">
					<span>Résumé</span>
					<ResumeLinks locales={resumeLocales} />
				</span>
			{/if}
			<a
				href={profile.githubUrl}
				rel="me external noopener noreferrer"
				target="_blank"
				class="inline-flex items-center gap-1.5 text-muted transition-colors duration-150 hover:text-accent"
				><GithubIcon aria-hidden="true" /><span>GitHub</span><ArrowRightUpIcon
					aria-hidden="true"
					class="opacity-60"
				/></a
			>
			<a
				href={profile.linkedinUrl}
				rel="me external noopener noreferrer"
				target="_blank"
				class="inline-flex items-center gap-1.5 text-muted transition-colors duration-150 hover:text-accent"
				><LinkedinIcon aria-hidden="true" /><span>LinkedIn</span><ArrowRightUpIcon
					aria-hidden="true"
					class="opacity-60"
				/></a
			>
		</div>
		<p class="flex items-center gap-1.5 font-mono text-xs text-faint">
			<TimeIcon aria-hidden="true" />
			<LocalTime timezone={profile.timezone} {locale} /> <span>local time</span>
		</p>
	</div>
</aside>

<style>
	/* Boxes like the hero's letters (`inline-block`), so each landing spot has a measurable centre. */
	[data-aside-letter] {
		display: inline-block;
	}

	/* The dock hands over to this copy once the portrait lands (no-JS and reduced motion: always). */
	.dock-slot:global([data-dock='away']) :global(.portrait) {
		visibility: hidden;
	}

	.index-link i {
		display: block;
		width: 2rem;
		height: 1px;
		background: currentColor;
	}

	.index-link:hover i,
	.index-link[aria-current='true'] i {
		width: 4.5rem;
		background: var(--accent);
	}

	/* The goo target: a rounded box the liquid merges into and never paints over. The current
	   section's pill is filled, so the index reads at a glance. */
	.pill {
		--pill-border: transparent;
		border: 1px solid var(--pill-border);
		border-radius: 9999px;
		padding: 0.3rem 0.75rem;
		transition:
			color 0.2s,
			border-color 0.2s,
			background-color 0.2s;
	}

	.index-link[aria-current='true'] .pill {
		--pill-border: var(--border);
		background: var(--surface-2);
	}

	/* With the blob cursor the rim turns into the liquid as the goo attaches (`--goo`), and under
	   the pointer the accent floods the pill (ink text), so pill and blob read as one drop. */
	:global(html[data-blob-cursor]) .pill {
		border-color: color-mix(in srgb, var(--accent) calc(var(--goo, 0) * 100%), var(--pill-border));
		box-shadow: inset 0 0 0 0 var(--accent);
		transition:
			color 0.2s 0.05s,
			border-color 0.2s,
			background-color 0.2s,
			box-shadow 0.3s cubic-bezier(0.22, 1, 0.36, 1);
	}

	:global(html[data-blob-cursor]) .index-link:hover .pill {
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1.5em var(--accent);
		color: var(--on-accent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.index-link i {
			transition:
				width 0.4s cubic-bezier(0.34, 1.56, 0.64, 1),
				background-color 0.2s;
		}
	}
</style>
