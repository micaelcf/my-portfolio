<!--
	Per-page head: title, description, canonical and hreflang alternates (absolute on ORIGIN),
	Open Graph / Twitter cards and optional JSON-LD.
-->
<script lang="ts">
	import type { Locale } from '#lib/i18n/locale.ts';
	import { LOCALES } from '#lib/i18n/locale.ts';
	import { pagePath, type PublicPage } from './links.ts';
	import { ogLocale, scriptJson, type JsonLd } from './seo.ts';

	interface Props {
		/** `ORIGIN` from the server load. */
		origin: string;
		locale: Locale;
		page: PublicPage;
		title: string;
		description: string;
		/** Root-relative OG image path (`/media/<hash>.png`). */
		image?: string | null;
		type?: 'website' | 'article' | 'profile';
		jsonLd?: JsonLd;
		/** Root-relative path of the page's Markdown twin (`/projects/<slug>.md`), if it has one. */
		markdownPath?: string;
	}

	let {
		origin,
		locale,
		page,
		title,
		description,
		image = null,
		type = 'website',
		jsonLd,
		markdownPath
	}: Props = $props();

	const url = (l: Locale) => new URL(pagePath(page, l), origin).href;
	const canonical = $derived(url(locale));
	const imageUrl = $derived(image ? new URL(image, origin).href : null);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonical} />
	{#each LOCALES as l (l)}
		<link rel="alternate" hreflang={l} href={url(l)} />
	{/each}
	<link rel="alternate" hreflang="x-default" href={url('en')} />
	<meta property="og:type" content={type} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={canonical} />
	<meta property="og:locale" content={ogLocale(locale)} />
	{#each LOCALES as l (l)}
		{#if l !== locale}
			<meta property="og:locale:alternate" content={ogLocale(l)} />
		{/if}
	{/each}
	{#if markdownPath}
		<link rel="alternate" type="text/markdown" href={new URL(markdownPath, origin).href} />
	{/if}
	{#if imageUrl}
		<meta property="og:image" content={imageUrl} />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:image" content={imageUrl} />
	{:else}
		<meta name="twitter:card" content="summary" />
	{/if}
	{#if jsonLd}
		<svelte:element this={"script"} type="application/ld+json">{scriptJson(jsonLd)}</svelte:element>
	{/if}
</svelte:head>
