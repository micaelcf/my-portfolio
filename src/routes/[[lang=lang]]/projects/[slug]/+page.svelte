<script lang="ts">
	import ProjectPage from '#lib/components/public/ProjectPage.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import { pageHref, pagePath } from '#lib/components/public/links.ts';
	import { creativeWorkJsonLd } from '#lib/components/public/seo.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const page = $derived({ route: 'project' as const, slug: data.vm.slug });
	const url = $derived(new URL(pagePath(page, data.locale), data.origin).href);
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	{page}
	title={data.vm.title}
	description={data.vm.pitch}
	image={data.ogImage}
	type="article"
	jsonLd={creativeWorkJsonLd(data.vm, data.locale, url, data.origin, data.ogImage)}
/>

<!-- As wide as the case study's images; its text column centres at max-w-3xl, the back link too. -->
<div class="mx-auto w-full max-w-5xl px-5 pt-8 pb-24 sm:px-8 sm:pt-12">
	<div class="mx-auto mb-8 max-w-3xl">
		<a
			href={pageHref({ route: 'projects' }, data.locale)}
			class="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>All projects</span></a
		>
	</div>
	<ProjectPage vm={data.vm} />
</div>
