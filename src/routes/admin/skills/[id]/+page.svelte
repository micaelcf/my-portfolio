<script lang="ts">
	import SkillGroupEditor from '#lib/components/admin/editors/SkillGroupEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit skill group · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<SkillGroupEditor entry={data.entry} />
{/key}
