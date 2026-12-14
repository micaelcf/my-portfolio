<!--
	Live HH:MM in an IANA timezone. Client-only: ISR HTML is cached, so a server-rendered time would
	be stale; until hydration it shows a neutral placeholder.
-->
<script lang="ts">
	import type { Locale } from '#lib/i18n/locale.ts';

	let {
		timezone,
		locale,
		class: className
	}: { timezone: string; locale: Locale; class?: string } = $props();

	let now = $state<Date>();

	const format = $derived(
		new Intl.DateTimeFormat(locale, {
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23',
			timeZone: timezone
		})
	);

	$effect(() => {
		now = new Date();
		const timer = setInterval(() => (now = new Date()), 15_000);
		return () => clearInterval(timer);
	});
</script>

<time class={['tabular-nums', className]} data-local-time datetime={now?.toISOString()}
	>{now ? format.format(now) : '--:--'}</time
>
