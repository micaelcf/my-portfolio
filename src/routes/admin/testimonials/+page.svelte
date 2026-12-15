<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import EntryList from '#lib/components/admin/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Testimonials · Backoffice</title>
</svelte:head>

<EntryList
	kind="testimonial"
	title="Testimonials"
	noun="testimonial"
	rows={data.rows}
	hrefFor={(id) => resolve('/admin/testimonials/[id]', { id })}
	onopen={(id) => goto(resolve('/admin/testimonials/[id]', { id }))}
/>
