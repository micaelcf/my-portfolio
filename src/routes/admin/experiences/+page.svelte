<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Experiences · Backoffice</title>
</svelte:head>

<EntryList
	kind="experience"
	title="Experiences"
	noun="experience"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/experiences/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/experiences/[id]', { id }))}
/>
