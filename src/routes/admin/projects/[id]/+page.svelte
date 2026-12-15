<script lang="ts">
	import ProjectEditor from '#lib/components/admin/editors/ProjectEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit project · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<ProjectEditor entry={data.entry} experiences={data.experiences} />
{/key}
