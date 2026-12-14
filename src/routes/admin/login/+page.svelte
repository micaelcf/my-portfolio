<script lang="ts">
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
		<button type="submit">Sign in with GitHub</button>
	</form>
</main>
