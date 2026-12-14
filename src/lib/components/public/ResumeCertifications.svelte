<!-- Résumé certifications section, from view models only (rendered by ResumePage and the editor preview). -->
<script lang="ts">
	import type { CertificationVM } from '#lib/content/view-models.ts';

	let { items }: { items: CertificationVM[] } = $props();

	const uid = $props.id();
	const headingId = `${uid}-certifications`;
</script>

<section aria-labelledby={headingId} data-resume-section="certifications">
	<h2 id={headingId} class="mb-5 font-mono text-xs tracking-[0.14em] text-faint uppercase">
		Certifications
	</h2>
	<ul class="grid gap-5">
		{#each items as cert, i (i)}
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
