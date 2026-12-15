<!-- Résumé skills section, from view models only (rendered by ResumePage and the editor preview). -->
<script lang="ts">
	import type { SkillGroupVM } from '#lib/content/view-models.ts';
	import Chip from '#lib/components/ui/Chip.svelte';
	import CodeIcon from '~icons/mingcute/code-line';

	let { groups }: { groups: SkillGroupVM[] } = $props();

	const uid = $props.id();
	const headingId = `${uid}-skills`;
</script>

<section aria-labelledby={headingId} data-resume-section="skills">
	<h2
		id={headingId}
		class="mb-5 flex items-center gap-1.5 font-mono text-xs tracking-[0.14em] text-faint uppercase"
	>
		<CodeIcon aria-hidden="true" /><span>Skills</span>
	</h2>
	<div class="grid gap-6 sm:grid-cols-2">
		{#each groups as group, i (i)}
			<div class="grid content-start gap-2">
				<h3 class="text-sm text-muted">{group.name}</h3>
				<div class="flex flex-wrap gap-1.5">
					<!-- Index keys: a skill saved twice must not crash the page. -->
					{#each group.skills as skill, j (j)}
						<Chip>{skill}</Chip>
					{/each}
				</div>
			</div>
		{/each}
	</div>
</section>
