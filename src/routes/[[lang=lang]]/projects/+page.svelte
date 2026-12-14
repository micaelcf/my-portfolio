<script lang="ts">
	import ProjectCard from '#lib/components/public/ProjectCard.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	page={{ route: 'projects' }}
	title="Projects"
	description="Case studies of products I designed and built, with the problem, my role and the outcome."
	image={data.ogImage}
/>

<div class="mx-auto w-full max-w-4xl px-5 pt-10 pb-24 sm:px-8 sm:pt-16">
	<header class="mb-10 grid gap-3">
		<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl" data-cursor-zone>
			Projects
		</h1>
		<p class="max-w-2xl text-lg text-muted">
			Case studies of products I designed and built, with the problem, my role and the outcome.
		</p>
	</header>

	{#if data.projects.length > 0}
		<div class="grid gap-4" data-project-list>
			{#each data.projects as project (project.slug)}
				<ProjectCard vm={project} locale={data.locale} headingLevel={2} />
			{/each}
		</div>
	{:else}
		<p class="text-muted">No projects published yet.</p>
	{/if}
</div>
