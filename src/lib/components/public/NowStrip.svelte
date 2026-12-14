<!-- Now strip, the hero's bottom edge (RF-051): current role, location + local time, status, résumé. -->
<script lang="ts">
	import type { HomeVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import LocalTime from './LocalTime.svelte';
	import ResumeLinks from './ResumeLinks.svelte';

	interface Props {
		now: HomeVM['now'];
		location: string;
		timezone: string;
		availability: string | null;
		resumeLocales: Locale[];
		locale: Locale;
	}

	let { now, location, timezone, availability, resumeLocales, locale }: Props = $props();
</script>

<dl
	data-now-strip
	class="grid grid-cols-2 border-t border-border text-sm lg:grid-cols-4 [&>div]:grid [&>div]:content-start [&>div]:gap-1 [&>div]:px-5 [&>div]:py-4 sm:[&>div]:px-8"
>
	{#if now}
		<div>
			<dt class="font-mono text-[0.68rem] tracking-[0.14em] text-faint uppercase">Now</dt>
			<dd class="font-medium text-fg" data-now-role>{now.role}</dd>
			<dd class="text-muted" data-now-company>{now.company}</dd>
		</div>
	{/if}
	<div>
		<dt class="font-mono text-[0.68rem] tracking-[0.14em] text-faint uppercase">Based in</dt>
		<dd class="font-medium text-fg" data-now-location>{location}</dd>
		<dd class="font-mono text-xs text-muted">
			<LocalTime {timezone} {locale} /> <span>local time</span>
		</dd>
	</div>
	{#if availability}
		<div>
			<dt class="font-mono text-[0.68rem] tracking-[0.14em] text-faint uppercase">Status</dt>
			<dd class="font-medium text-fg">{availability}</dd>
		</div>
	{/if}
	{#if resumeLocales.length > 0}
		<div>
			<dt class="font-mono text-[0.68rem] tracking-[0.14em] text-faint uppercase">Résumé</dt>
			<dd class="text-muted">PDF download</dd>
			<dd><ResumeLinks locales={resumeLocales} /></dd>
		</div>
	{/if}
</dl>
