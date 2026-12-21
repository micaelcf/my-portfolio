<!-- Résumé education section, from view models only (rendered by ResumePage and the editor preview). -->
<script lang="ts">
	import type { EducationVM } from '#lib/content/view-models.ts';
	import SchoolIcon from '~icons/mingcute/school-line';
	import Period from './Period.svelte';

	let { items }: { items: EducationVM[] } = $props();

	/** An `https:` URL, without the punctuation that closes its sentence or parenthesis. */
	const URL_PART = /(https:\/\/\S+?)(?=[.,;:!?)]*(?:\s|$))/;

	const uid = $props.id();
	const headingId = `${uid}-education`;
</script>

<section aria-labelledby={headingId} data-resume-section="education">
	<h2
		id={headingId}
		class="mb-5 flex items-center gap-1.5 font-mono text-xs tracking-[0.14em] text-faint uppercase"
	>
		<SchoolIcon aria-hidden="true" /><span>Education</span>
	</h2>
	<ul class="grid gap-5">
		{#each items as item, i (i)}
			<li class="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-6">
				<Period period={item.period} class="pt-1 font-mono text-xs text-faint" />
				<div class="grid gap-1">
					<h3 class="text-lg font-medium text-fg">
						<span>{item.degree}</span><span aria-hidden="true" class="mx-2 text-faint">·</span><span
							>{item.field}</span
						>
					</h3>
					<p class="text-sm text-accent">{item.institution}</p>
					{#if item.description}
						<!-- Odd parts of the split are the URLs (the capture group): they become links. -->
						<p class="text-muted">
							{#each item.description.split(URL_PART) as part, p (p)}{#if p % 2 === 1}<a
										href={part}
										rel="external noopener noreferrer"
										target="_blank"
										class="break-all text-accent underline underline-offset-4">{part}</a
									>{:else}{part}{/if}{/each}
						</p>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</section>
