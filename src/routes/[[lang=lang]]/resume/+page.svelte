<script lang="ts">
	import ResumePage from '#lib/components/public/ResumePage.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import { pagePath } from '#lib/components/public/links.ts';
	import { resumeJsonLd } from '#lib/components/public/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const profile = $derived(data.vm.profile);
	const title = $derived(
		data.vm.now ? `Résumé · ${profile.name} · ${data.vm.now.role}` : `Résumé · ${profile.name}`
	);
	const description = $derived(
		`Résumé of ${profile.name}, senior full-stack engineer in ${profile.location}: each role with the case studies built in it, plus education, certifications and skills.`
	);
	const jsonLd = $derived.by(() => {
		const url = (route: 'home' | 'resume') =>
			new URL(pagePath({ route }, data.locale), data.origin).href;
		return resumeJsonLd(
			data.vm,
			{
				url: url('resume'),
				name: title,
				locale: data.locale,
				origin: data.origin,
				image: data.ogImage
			},
			[
				{ name: 'Home', url: url('home') },
				{ name: 'Résumé', url: url('resume') }
			]
		);
	});
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	page={{ route: 'resume' }}
	{title}
	{description}
	image={data.ogImage}
	type="profile"
	{jsonLd}
/>

<div class="mx-auto w-full max-w-4xl px-5 pt-10 pb-24 sm:px-8 sm:pt-16">
	<ResumePage vm={data.vm} locale={data.locale} />
</div>
