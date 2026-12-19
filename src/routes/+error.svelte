<!--
	URLs that match no route, including the ones the `lang` matcher rejects, render here inside the
	root layout only: no public shell, no load and no database read. The `[[lang=lang]]` layout that
	loads the client catalog never runs either, so this page loads the URL's locale itself (hooks
	already render it in that locale on the server) and keeps `<html lang>` in sync on client-side
	navigation. It mounts the blob cursor itself, so the status blobs have a goo to reach for.
-->
<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import CursorLoader from '#lib/components/public/CursorLoader.svelte';
	import ErrorPage from '#lib/components/public/ErrorPage.svelte';
	import { switchLocale } from '#lib/i18n/client.ts';
	import { localeFromPath } from '#lib/i18n/locale.ts';

	const locale = $derived(localeFromPath(page.url.pathname));

	if (browser) await switchLocale(localeFromPath(page.url.pathname));

	$effect(() => {
		document.documentElement.lang = locale;
	});
</script>

<main id="content">
	<ErrorPage />
</main>

<CursorLoader pathname={page.url.pathname} />
