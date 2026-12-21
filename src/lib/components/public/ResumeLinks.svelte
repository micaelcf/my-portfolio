<!-- Résumé PDF downloads through the stable aliases, one per locale that has an upload. -->
<script lang="ts">
	import { track } from '#lib/analytics.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import DownloadIcon from '~icons/mingcute/download-2-line';
	import { resumePdfHref } from './links.ts';

	let { locales, class: className }: { locales: Locale[]; class?: string } = $props();
</script>

<span class={['inline-flex items-center gap-1.5', className]}>
	{#each locales as l (l)}
		<a
			href={resumePdfHref(l)}
			hreflang={l}
			type="application/pdf"
			data-sveltekit-reload
			class="inline-flex min-h-6 min-w-6 items-center gap-1 rounded-md border border-border px-2 py-0.5 font-mono text-xs text-fg transition-colors duration-150 hover:border-accent hover:text-accent"
			onclick={() => track('resume_download', { locale: l })}
		>
			<DownloadIcon aria-hidden="true" />
			<span aria-hidden="true">{l === 'pt-BR' ? 'PT' : 'EN'}</span>
			<span class="sr-only"
				>{l === 'pt-BR' ? 'Résumé in Portuguese (PDF)' : 'Résumé in English (PDF)'}</span
			>
		</a>
	{/each}
</span>
