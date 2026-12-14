<!-- Résumé, rendered from its view model only: profile, experience, education, certifications, skills. -->
<script lang="ts">
	import type { ResumeVM } from '#lib/content/view-models.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import ExperienceItem from './ExperienceItem.svelte';
	import Period from './Period.svelte';

	let { vm }: { vm: ResumeVM } = $props();
</script>

<article class="grid gap-14">
	<header class="grid gap-3">
		<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl" data-cursor-zone>
			{vm.profile.name}
		</h1>
		<p class="max-w-2xl text-lg text-muted">{vm.profile.headline}</p>
		<p class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-faint">
			<span>{vm.profile.location}</span>
			<a
				class="text-accent underline-offset-4 hover:underline"
				href={`mailto:${vm.profile.email}`}
				rel="external">{vm.profile.email}</a
			>
			<a
				class="text-accent underline-offset-4 hover:underline"
				href={vm.profile.githubUrl}
				rel="external noopener noreferrer"
				target="_blank">GitHub ↗</a
			>
			<a
				class="text-accent underline-offset-4 hover:underline"
				href={vm.profile.linkedinUrl}
				rel="external noopener noreferrer"
				target="_blank">LinkedIn ↗</a
			>
		</p>
	</header>

	{#if vm.experiences.length > 0}
		<section aria-labelledby="resume-experience" data-resume-section="experience">
			<h2 id="resume-experience" class="heading">Experience</h2>
			<div class="-mx-4 grid gap-2 sm:-mx-5">
				{#each vm.experiences as experience, i (i)}
					<ExperienceItem vm={experience} />
				{/each}
			</div>
		</section>
	{/if}

	{#if vm.education.length > 0}
		<section aria-labelledby="resume-education" data-resume-section="education">
			<h2 id="resume-education" class="heading">Education</h2>
			<ul class="grid gap-5">
				{#each vm.education as item, i (i)}
					<li class="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-6">
						<Period period={item.period} class="pt-1 font-mono text-xs text-faint" />
						<div class="grid gap-1">
							<h3 class="text-lg font-medium text-fg">
								<span>{item.degree}</span><span aria-hidden="true" class="mx-2 text-faint">·</span
								><span>{item.field}</span>
							</h3>
							<p class="text-sm text-accent">{item.institution}</p>
							{#if item.description}
								<p class="text-muted">{item.description}</p>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if vm.certifications.length > 0}
		<section aria-labelledby="resume-certifications" data-resume-section="certifications">
			<h2 id="resume-certifications" class="heading">Certifications</h2>
			<ul class="grid gap-5">
				{#each vm.certifications as cert, i (i)}
					<li class="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-6">
						<span class="pt-1 font-mono text-xs text-faint">
							<time datetime={cert.issued.iso}>{cert.issued.label}</time>
							{#if cert.expires}
								– <time datetime={cert.expires.iso}>{cert.expires.label}</time>
							{/if}
						</span>
						<div class="grid gap-1">
							<h3 class="text-lg font-medium text-fg">{cert.name}</h3>
							<p class="text-sm text-muted">{cert.issuer}</p>
							{#if cert.credentialUrl}
								<a
									class="text-sm text-accent underline-offset-4 hover:underline"
									href={cert.credentialUrl}
									rel="external noopener noreferrer"
									target="_blank">View credential ↗</a
								>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if vm.skills.length > 0}
		<section aria-labelledby="resume-skills" data-resume-section="skills">
			<h2 id="resume-skills" class="heading">Skills</h2>
			<div class="grid gap-6 sm:grid-cols-2">
				{#each vm.skills as group, i (i)}
					<div class="grid content-start gap-2">
						<h3 class="text-sm text-muted">{group.name}</h3>
						<div class="flex flex-wrap gap-1.5">
							{#each group.skills as skill (skill)}
								<Chip>{skill}</Chip>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}
</article>

<style>
	.heading {
		margin-bottom: 1.25rem;
		color: var(--faint);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
</style>
