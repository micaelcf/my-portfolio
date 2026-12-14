<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Certifications · Backoffice</title>
</svelte:head>

<EntryList
	kind="certification"
	title="Certifications"
	noun="certification"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/certifications/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/certifications/[id]', { id }))}
/>
