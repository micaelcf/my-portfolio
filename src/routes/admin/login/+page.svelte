<script lang="ts">
	import GithubIcon from '~icons/mingcute/github-line';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Sign in · Backoffice</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<h1>Backoffice</h1>
	{#if data.error}
		<p role="alert">{data.error}</p>
	{/if}
	<form method="POST">
		<button type="submit"><GithubIcon aria-hidden="true" /> <span>Sign in with GitHub</span></button
		>
	</form>
</main>
