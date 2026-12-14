<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Skills · Backoffice</title>
</svelte:head>

<EntryList
	kind="skill_group"
	title="Skills"
	noun="skill group"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/skills/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/skills/[id]', { id }))}
/>
