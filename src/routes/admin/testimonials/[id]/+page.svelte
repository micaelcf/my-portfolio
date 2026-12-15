<script lang="ts">
	import TestimonialEditor from '#lib/components/admin/editors/TestimonialEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit testimonial · Backoffice</title>
</svelte:head>

{#key data.entry.id}
	<TestimonialEditor entry={data.entry} />
{/key}
