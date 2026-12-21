<!-- Résumé, rendered from its view model only: profile, experience, education, certifications, skills. -->
<script lang="ts">
	import type { ResumeVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import DownloadIcon from '~icons/mingcute/download-2-line';
	import GithubIcon from '~icons/mingcute/github-line';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import MailIcon from '~icons/mingcute/mail-line';
	import LocationIcon from '~icons/mingcute/location-line';
	import ExperienceItem from './ExperienceItem.svelte';
	import PillLink from './PillLink.svelte';
	import ResumeCertifications from './ResumeCertifications.svelte';
	import ResumeEducation from './ResumeEducation.svelte';
	import ResumeLinks from './ResumeLinks.svelte';
	import ResumeSkills from './ResumeSkills.svelte';

	let { vm, locale }: { vm: ResumeVM; locale: Locale } = $props();
</script>

<article class="grid gap-14">
	<header class="grid gap-3">
		<h1 class="text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
			{vm.profile.name}
		</h1>
		<p class="max-w-2xl text-lg text-muted">{vm.profile.headline}</p>
		<p class="flex flex-wrap items-center gap-2 text-sm text-faint" data-resume-contact>
			<span class="mr-2 inline-flex items-center gap-1.5"
				><LocationIcon aria-hidden="true" /><span>{vm.profile.location}</span></span
			>
			<PillLink href={`mailto:${vm.profile.email}`} rel="external"
				><MailIcon aria-hidden="true" class="text-accent" /><span>{vm.profile.email}</span
				></PillLink
			>
			<PillLink href={vm.profile.githubUrl} rel="me external noopener noreferrer" target="_blank"
				><GithubIcon aria-hidden="true" class="text-accent" /><span>GitHub</span><ArrowRightUpIcon
					aria-hidden="true"
					class="opacity-60"
				/></PillLink
			>
			<PillLink href={vm.profile.linkedinUrl} rel="me external noopener noreferrer" target="_blank"
				><LinkedinIcon aria-hidden="true" class="text-accent" /><span>LinkedIn</span
				><ArrowRightUpIcon aria-hidden="true" class="opacity-60" /></PillLink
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
					<ExperienceItem vm={experience} {locale} />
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
