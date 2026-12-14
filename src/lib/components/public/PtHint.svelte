<!--
	Dismissible hint on English pages for visitors whose browser prefers Portuguese (RF-003).
	Client-only (ISR HTML is shared by everyone); the dismissal persists in
	`localStorage.pt_hint_dismissed`. Its copy is Portuguese in every locale, so it is not extracted.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { pageHref, type PublicPage } from './links.ts';

	let { locale, page }: { locale: Locale; page: PublicPage } = $props();

	const KEY = 'pt_hint_dismissed';

	let prefersPt = $state(false);
	let dismissed = $state(false);

	const show = $derived(locale === 'en' && prefersPt && !dismissed);

	onMount(() => {
		prefersPt = navigator.language.toLowerCase().startsWith('pt');
		try {
			dismissed = localStorage.getItem(KEY) === '1';
		} catch {
			dismissed = false;
		}
	});

	function dismiss() {
		dismissed = true;
		try {
			localStorage.setItem(KEY, '1');
		} catch {
			// Storage unavailable: hidden for this page view only.
		}
	}
</script>

{#if show}
	<!-- @wc-ignore -->
	<aside
		data-pt-hint
		lang="pt-BR"
		aria-label="Versão em português"
		class="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-surface p-3 pl-4 text-sm text-fg shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6"
	>
		<p class="flex-1">
			Prefere ler em português?
			<a
				class="font-medium text-accent underline underline-offset-4"
				href={pageHref(page, 'pt-BR')}
				hreflang="pt-BR">Ver esta página em português</a
			>
		</p>
		<button
			type="button"
			class="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
			aria-label="Dispensar"
			onclick={dismiss}
		>
			<svg
				viewBox="0 0 24 24"
				class="size-4"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<path d="M6 6l12 12M18 6L6 18" />
			</svg>
		</button>
	</aside>
{/if}
