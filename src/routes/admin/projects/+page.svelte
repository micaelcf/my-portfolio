<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Projects · Backoffice</title>
</svelte:head>

<EntryList
	kind="project"
	title="Projects"
	noun="project"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/projects/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/projects/[id]', { id }))}
/>
