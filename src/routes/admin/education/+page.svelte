<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Education · Backoffice</title>
</svelte:head>

<EntryList
	kind="education"
	title="Education"
	noun="education entry"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/education/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/education/[id]', { id }))}
/>
