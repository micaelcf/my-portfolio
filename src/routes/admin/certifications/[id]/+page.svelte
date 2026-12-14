<script lang="ts">
	import CertificationEditor from '#lib/components/admin/editors/CertificationEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit certification · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<CertificationEditor entry={data.entry} />
{/key}
