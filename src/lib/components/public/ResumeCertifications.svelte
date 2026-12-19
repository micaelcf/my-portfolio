<!--
	Résumé certifications section, from view models only (rendered by ResumePage and the editor
	preview). Like the home experience list, the first ones (in the admin's order) stay open and the
	rest fold behind a native `<details>` disclosure: it works without JS, keeps every certification
	in the HTML for crawlers, prints unfolded, and animates its height where `::details-content` is
	supported.
-->
<script lang="ts">
	import type { CertificationVM } from '#lib/content/view-models.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import CertificateIcon from '~icons/mingcute/certificate-line';
	import DownIcon from '~icons/mingcute/down-line';

	interface Props {
		items: CertificationVM[];
		/** Certifications shown before the disclosure. */
		visible?: number;
	}

	let { items, visible = 5 }: Props = $props();

	const uid = $props.id();
	const headingId = `${uid}-certifications`;

	const recent = $derived(items.slice(0, visible));
	const earlier = $derived(items.slice(visible));

	let open = $state(false);
	/** Whether the disclosure was open before printing, restored after. */
	let openBeforePrint = false;

	// A printed résumé lists every certification. Print CSS unfolds the disclosure where
	// `::details-content` exists (Baseline since September 2025); older browsers cannot show the
	// content of a closed `<details>` from CSS, so printing opens it and closing the dialog restores it.
	function beforePrint() {
		openBeforePrint = open;
		open = true;
	}

	function afterPrint() {
		open = openBeforePrint;
	}
</script>

<svelte:window onbeforeprint={beforePrint} onafterprint={afterPrint} />

{#snippet certification(cert: CertificationVM)}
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
					class="inline-flex items-center gap-1 justify-self-start text-sm text-accent underline-offset-4 hover:underline"
					href={cert.credentialUrl}
					rel="external noopener noreferrer"
					target="_blank"><span>View credential</span><ArrowRightUpIcon aria-hidden="true" /></a
				>
			{/if}
		</div>
	</li>
{/snippet}

<section aria-labelledby={headingId} data-resume-section="certifications">
	<h2
		id={headingId}
		class="mb-5 flex items-center gap-1.5 font-mono text-xs tracking-[0.14em] text-faint uppercase"
	>
		<CertificateIcon aria-hidden="true" /><span>Certifications</span>
	</h2>
	<ul class="grid gap-5">
		{#each recent as cert, i (i)}
			{@render certification(cert)}
		{/each}
	</ul>
	{#if earlier.length > 0}
		<details class="earlier mt-5" data-earlier-certifications bind:open>
			<summary
				class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-medium text-fg transition-colors duration-150 select-none hover:border-accent hover:text-accent"
			>
				<span class="when-closed">Show {earlier.length} more certifications</span>
				<span class="when-open">Show fewer certifications</span>
				<DownIcon aria-hidden="true" class="chevron" />
			</summary>
			<ul class="mt-5 grid gap-5">
				{#each earlier as cert, i (i)}
					{@render certification(cert)}
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	.earlier summary {
		list-style: none;
	}

	.earlier summary::-webkit-details-marker {
		display: none;
	}

	.earlier .when-open,
	.earlier[open] .when-closed {
		display: none;
	}

	.earlier[open] .when-open {
		display: inline;
	}

	.earlier :global(.chevron) {
		transition: transform 0.2s ease;
	}

	.earlier[open] :global(.chevron) {
		transform: rotate(180deg);
	}

	.earlier {
		interpolate-size: allow-keywords;
	}

	.earlier::details-content {
		block-size: 0;
		overflow: clip;
		transition:
			block-size 0.35s ease,
			content-visibility 0.35s allow-discrete;
	}

	.earlier[open]::details-content {
		block-size: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.earlier::details-content,
		.earlier :global(.chevron) {
			transition: none;
		}
	}

	/* A printed résumé lists every certification: unfold the disclosure and drop its toggle. */
	@media print {
		.earlier summary {
			display: none;
		}

		.earlier::details-content {
			content-visibility: visible;
			block-size: auto;
			transition: none;
		}

		.earlier > ul {
			margin-top: 0;
		}
	}
</style>
