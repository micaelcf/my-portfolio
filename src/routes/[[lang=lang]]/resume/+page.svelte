<script lang="ts">
	import ResumePage from '#lib/components/public/ResumePage.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	page={{ route: 'resume' }}
	title={`Résumé · ${data.vm.profile.name}`}
	description={data.vm.profile.headline}
	image={data.ogImage}
	type="profile"
/>

<div class="mx-auto w-full max-w-4xl px-5 pt-10 pb-24 sm:px-8 sm:pt-16">
	<ResumePage vm={data.vm} />
</div>
