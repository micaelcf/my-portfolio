<!--
	Split view left column (RF-052): sticky full-height column on wide screens, a sticky top bar on
	narrow ones. Holds the empty, fixed-size dock slot the portrait travels onto, the index with the
	scrollspy state (`aria-current`), résumé, GitHub and LinkedIn.
-->
<script module lang="ts">
	export type SectionId = 'about' | 'experience' | 'work' | 'toolkit' | 'contact';
</script>

<script lang="ts">
	import type { ProfileVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import LocalTime from './LocalTime.svelte';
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
</script>

<aside
	class="aside sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-bg/90 px-5 py-3 backdrop-blur-md sm:px-8 lg:h-dvh lg:flex-col lg:items-stretch lg:gap-5 lg:border-0 lg:bg-transparent lg:px-0 lg:py-14 lg:backdrop-blur-none"
	data-home-aside
>
	<div class="flex items-center gap-3 lg:gap-4">
		<span class="block size-10 shrink-0 rounded-full lg:size-18" data-dock-slot aria-hidden="true"
		></span>
		<div class="grid min-w-0">
			<p
				class="truncate text-base font-semibold tracking-tight text-fg lg:text-3xl"
				data-aside-name
			>
				{profile.name}
			</p>
			<p class="truncate font-mono text-xs text-muted" data-aside-location>{profile.location}</p>
		</div>
	</div>

	<p class="hidden max-w-sm text-muted lg:block" data-aside-headline>{profile.headline}</p>

	<nav aria-label="Sections" class="hidden lg:mt-4 lg:grid lg:gap-1">
		{#each sections as section (section.id)}
			<a
				href={`#${section.id}`}
				aria-current={active === section.id ? 'true' : undefined}
				class="index-link flex items-center gap-3.5 py-1.5 font-mono text-xs tracking-[0.14em] text-faint uppercase transition-colors duration-200 hover:text-fg aria-[current=true]:text-fg"
			>
				<i aria-hidden="true"></i>{section.label}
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
				rel="external noopener noreferrer"
				target="_blank"
				class="text-muted transition-colors duration-150 hover:text-accent">GitHub ↗</a
			>
			<a
				href={profile.linkedinUrl}
				rel="external noopener noreferrer"
				target="_blank"
				class="text-muted transition-colors duration-150 hover:text-accent">LinkedIn ↗</a
			>
		</div>
		<p class="font-mono text-xs text-faint">
			<LocalTime timezone={profile.timezone} {locale} /> <span>local time</span>
		</p>
	</div>
</aside>

<style>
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

	@media (prefers-reduced-motion: no-preference) {
		.index-link i {
			transition:
				width 0.4s cubic-bezier(0.34, 1.56, 0.64, 1),
				background-color 0.2s;
		}
	}
</style>
