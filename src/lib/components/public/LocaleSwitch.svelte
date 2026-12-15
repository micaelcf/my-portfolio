<!-- EN / PT switcher: the same page in the other locale (Q7: every published item exists in both). -->
<script lang="ts">
	import type { Locale } from '#lib/i18n/locale.ts';
	import TranslateIcon from '~icons/mingcute/translate-line';
	import { pageHref, type PublicPage } from './links.ts';

	let { locale, page }: { locale: Locale; page: PublicPage } = $props();

	const options = $derived([
		{ locale: 'en' as const, short: 'EN', href: pageHref(page, 'en') },
		{ locale: 'pt-BR' as const, short: 'PT', href: pageHref(page, 'pt-BR') }
	]);
</script>

<nav
	aria-label="Language"
	data-locale-switch
	class="flex items-center rounded-full border border-border p-0.5 font-mono text-xs"
>
	<TranslateIcon aria-hidden="true" class="mx-1.5 text-muted" />
	{#each options as option (option.locale)}
		<a
			href={option.href}
			hreflang={option.locale}
			lang={option.locale}
			aria-current={option.locale === locale ? 'true' : undefined}
			class={[
				'rounded-full px-2.5 py-1 transition-colors duration-150',
				option.locale === locale ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
			]}
		>
			<span aria-hidden="true">{option.short}</span>
			<!-- @wc-ignore -->
			<span class="sr-only">{option.locale === 'en' ? 'English' : 'Português'}</span>
		</a>
	{/each}
</nav>
