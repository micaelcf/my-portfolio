<script lang="ts">
	import ExperienceEditor from '#lib/components/admin/editors/ExperienceEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit experience · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<ExperienceEditor entry={data.entry} />
{/key}
