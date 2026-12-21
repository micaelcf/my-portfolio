<script lang="ts">
	import ProjectCard from '#lib/components/public/ProjectCard.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import { pagePath, type PublicPage } from '#lib/components/public/links.ts';
	import { projectsJsonLd } from '#lib/components/public/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const title = $derived(`Case studies · ${data.authorName}`);
	const description = $derived(
		'Case studies of products I designed and built, from billing and reports to an AI review pipeline, each with the problem, my role and the outcome.'
	);
	const jsonLd = $derived.by(() => {
		const url = (page: PublicPage) => new URL(pagePath(page, data.locale), data.origin).href;
		const self = url({ route: 'projects' });
		return projectsJsonLd(
			data.authorName,
			description,
			data.projects.map((project) => ({
				name: project.title,
				url: url({ route: 'project', slug: project.slug })
			})),
			{ url: self, name: title, locale: data.locale, origin: data.origin, image: data.ogImage },
			[
				{ name: 'Home', url: url({ route: 'home' }) },
				{ name: 'Projects', url: self }
			]
		);
	});
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	page={{ route: 'projects' }}
	{title}
	{description}
	image={data.ogImage}
	{jsonLd}
/>

<div class="mx-auto w-full max-w-4xl px-5 pt-10 pb-24 sm:px-8 sm:pt-16">
	<header class="mb-10 grid gap-3">
		<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl">Projects</h1>
		<p class="max-w-2xl text-lg text-muted">{description}</p>
	</header>

	{#if data.projects.length > 0}
		<div class="grid gap-4" data-project-list>
			{#each data.projects as project, i (project.slug)}
				<ProjectCard vm={project} locale={data.locale} headingLevel={2} eager={i === 0} />
			{/each}
		</div>
	{:else}
		<p class="text-muted">No projects published yet.</p>
	{/if}
</div>
