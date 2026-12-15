<!-- Localized error page (missing slug or locale → 404). Copy follows the request locale. -->
<script lang="ts">
	import { page } from '$app/state';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import { pageHref } from '#lib/components/public/links.ts';
	import { localeFromPath } from '#lib/i18n/locale.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';

	const notFound = $derived(page.status === 404);
	const home = $derived(pageHref({ route: 'home' }, localeFromPath(page.url.pathname)));
</script>

<svelte:head>
	<title>{notFound ? 'Page not found' : 'Something went wrong'}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div
	class="mx-auto grid w-full max-w-2xl justify-items-start gap-5 px-5 py-24 sm:px-8"
	data-error-page
>
	<p class="font-mono text-sm text-accent">{page.status}</p>
	<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
		{#if notFound}
			<span>Page not found</span>
		{:else}
			<span>Something went wrong</span>
		{/if}
	</h1>
	<p class="text-lg text-muted">
		{#if notFound}
			<span>This page doesn't exist or has moved.</span>
		{:else}
			<span>An unexpected error happened. Please try again in a moment.</span>
		{/if}
	</p>
	<a href={home} class={buttonClasses('secondary', 'md')}
		><ArrowLeftIcon aria-hidden="true" /><span>Back to home</span></a
	>
</div>
