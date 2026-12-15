<!-- Résumé, rendered from its view model only: profile, experience, education, certifications, skills. -->
<script lang="ts">
	import type { ResumeVM } from '#lib/content/view-models.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import DownloadIcon from '~icons/mingcute/download-2-line';
	import GithubIcon from '~icons/mingcute/github-line';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import MailIcon from '~icons/mingcute/mail-line';
	import LocationIcon from '~icons/mingcute/location-line';
	import ExperienceItem from './ExperienceItem.svelte';
	import ResumeCertifications from './ResumeCertifications.svelte';
	import ResumeEducation from './ResumeEducation.svelte';
	import ResumeLinks from './ResumeLinks.svelte';
	import ResumeSkills from './ResumeSkills.svelte';

	let { vm }: { vm: ResumeVM } = $props();
</script>

<article class="grid gap-14">
	<header class="grid gap-3">
		<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl" data-cursor-zone>
			{vm.profile.name}
		</h1>
		<p class="max-w-2xl text-lg text-muted">{vm.profile.headline}</p>
		<p class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-faint">
			<span class="inline-flex items-center gap-1.5"
				><LocationIcon aria-hidden="true" /><span>{vm.profile.location}</span></span
			>
			<a
				class="inline-flex items-center gap-1.5 text-accent underline-offset-4 hover:underline"
				href={`mailto:${vm.profile.email}`}
				rel="external"><MailIcon aria-hidden="true" /><span>{vm.profile.email}</span></a
			>
			<a
				class="inline-flex items-center gap-1.5 text-accent underline-offset-4 hover:underline"
				href={vm.profile.githubUrl}
				rel="external noopener noreferrer"
				target="_blank"
				><GithubIcon aria-hidden="true" /><span>GitHub</span><ArrowRightUpIcon
					aria-hidden="true"
					class="opacity-60"
				/></a
			>
			<a
				class="inline-flex items-center gap-1.5 text-accent underline-offset-4 hover:underline"
				href={vm.profile.linkedinUrl}
				rel="external noopener noreferrer"
				target="_blank"
				><LinkedinIcon aria-hidden="true" /><span>LinkedIn</span><ArrowRightUpIcon
					aria-hidden="true"
					class="opacity-60"
				/></a
			>
		</p>
		{#if vm.resumeLocales.length > 0}
			<p class="flex flex-wrap items-center gap-2 text-sm text-muted" data-resume-downloads>
				<DownloadIcon aria-hidden="true" />
				<span>Download PDF</span>
				<ResumeLinks locales={vm.resumeLocales} />
			</p>
		{/if}
	</header>

	{#if vm.experiences.length > 0}
		<section aria-labelledby="resume-experience" data-resume-section="experience">
			<h2
				id="resume-experience"
				class="mb-5 flex items-center gap-1.5 font-mono text-xs tracking-[0.14em] text-faint uppercase"
			>
				<BriefcaseIcon aria-hidden="true" /><span>Experience</span>
			</h2>
			<div class="-mx-4 grid gap-2 sm:-mx-5">
				{#each vm.experiences as experience, i (i)}
					<ExperienceItem vm={experience} />
				{/each}
			</div>
		</section>
	{/if}

	{#if vm.education.length > 0}
		<ResumeEducation items={vm.education} />
	{/if}

	{#if vm.certifications.length > 0}
		<ResumeCertifications items={vm.certifications} />
	{/if}

	{#if vm.skills.length > 0}
		<ResumeSkills groups={vm.skills} />
	{/if}
</article>
