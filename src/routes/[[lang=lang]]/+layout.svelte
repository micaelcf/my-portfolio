<!--
	Public shell: header (home, projects, résumé, locale switch, theme), footer, pt hint, the
	card → case-study View Transition and the blob cursor (three.js, loaded after idle, and only where
	it can show: fine pointer, no reduced motion, preference on). `/admin` never renders this layout,
	so the cursor never mounts there.
-->
<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import CursorLoader from '#lib/components/public/CursorLoader.svelte';
	import CursorToggle from '#lib/components/public/CursorToggle.svelte';
	import LocaleSwitch from '#lib/components/public/LocaleSwitch.svelte';
	import PtHint from '#lib/components/public/PtHint.svelte';
	import ScrollTop from '#lib/components/public/ScrollTop.svelte';
	import { pageFromRoute, pageHref } from '#lib/components/public/links.ts';
	import { switchLocale } from '#lib/i18n/client.ts';
	import { localeFromPath } from '#lib/i18n/locale.ts';
	import { prefersReducedMotion } from '#lib/motion/preferences.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const current = $derived(pageFromRoute(page.route.id, page.params));

	// SSR sets `<html lang>` (hooks); client-side locale switches must keep it in sync (WCAG 3.1.1).
	$effect(() => {
		document.documentElement.lang = data.locale;
	});

	// A locale switch commits the new catalogs only now that the navigation is happening (the load
	// only fetched them: it also runs for hover preloads). `switchLocale` compares with what was
	// last committed, so a navigation that supersedes another one restores its own locale.
	//
	// Native View Transitions only (motion.md): the clicked card names its title/cover just before
	// navigating and the case-study header carries the same names. Same-page (hash) moves skip it.
	onNavigate(async (nav) => {
		if (nav.to) await switchLocale(localeFromPath(nav.to.url.pathname));
		if (!document.startViewTransition || prefersReducedMotion()) return;
		if (nav.from?.url.pathname === nav.to?.url.pathname) return;
		const { promise, resolve } = Promise.withResolvers<void>();
		document.startViewTransition(async () => {
			resolve();
			await nav.complete;
		});
		return promise;
	});

	const nav = $derived([
		{ page: { route: 'projects' as const }, label: 'Projects' },
		{ page: { route: 'resume' as const }, label: 'Résumé' }
	]);
</script>

<div class="site flex min-h-dvh flex-col">
	<a
		href="#content"
		class="sr-only z-50 rounded-full bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
		>Skip to content</a
	>
	<header
		class="relative z-40 mx-auto flex h-16 w-full max-w-310 items-center gap-2 px-5 sm:gap-4 sm:px-8"
	>
		<a
			href={pageHref({ route: 'home' }, data.locale)}
			class="mr-auto -ml-1.5 inline-flex h-10 items-center gap-2 rounded-full pl-1.5 text-fg hover:bg-surface-2 sm:pr-3"
		>
			<!-- The mark is a goo target the size of the drawn blob (25 of its 32 units), so the blob
			     cursor's liquid bridges into it, and it swells as the bridge forms (`--goo`, 0..1). -->
			<span data-goo="blob" class="relative m-[3px] size-[22px] shrink-0">
				<svg
					viewBox="0 0 32 32"
					class="absolute -inset-[3px] size-7 [scale:calc(1+var(--goo,0)*0.12)]"
					aria-hidden="true"
				>
					<path
						fill="var(--accent)"
						d="M16 3c6.6 0 12.5 4.4 12.5 11.6S23.6 29 16.4 29 3.5 24.4 3.5 16.9 9.4 3 16 3Z"
					/>
					<circle cx="21.5" cy="9.5" r="2.6" fill="var(--bg)" />
				</svg>
			</span>
			<!-- @wc-ignore -->
			<span class="text-[1.05rem] font-semibold tracking-[-0.035em] max-sm:sr-only"
				>micaelcf<span class="text-accent" aria-hidden="true">.</span></span
			>
			<span class="sr-only">Home</span>
		</a>
		<nav aria-label="Primary" class="flex items-center gap-1 text-sm">
			{#each nav as item (item.page.route)}
				<a
					href={pageHref(item.page, data.locale)}
					aria-current={current.route === item.page.route ? 'page' : undefined}
					class={[
						'rounded-full px-3 py-1.5 transition-colors duration-150 hover:text-fg',
						current.route === item.page.route ? 'text-fg' : 'text-muted'
					]}>{item.label}</a
				>
			{/each}
		</nav>
		<LocaleSwitch locale={data.locale} page={current} />
		<CursorToggle />
		<ThemeToggle />
	</header>

	<main id="content" class="flex-1">
		{@render children()}
	</main>

	<footer
		class="mx-auto flex w-full max-w-310 flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-6 text-xs text-faint sm:px-8"
	>
		<span>Made with ❤️ by Micael Lima</span>
	</footer>
</div>

<PtHint locale={data.locale} page={current} />

<ScrollTop />

<CursorLoader pathname={page.url.pathname} />

<style>
	/* Clip (not hide) horizontal overflow from the blob effects: `clip` keeps sticky children working. */
	.site {
		overflow-x: clip;
	}
</style>
