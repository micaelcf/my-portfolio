<script lang="ts">
	import EducationEditor from '#lib/components/admin/editors/EducationEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit education entry · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<EducationEditor entry={data.entry} />
{/key}
