<!-- Now strip, the hero's bottom edge (RF-051): current role, location + local time, status, résumé. -->
<script lang="ts">
	import type { HomeVM } from '#lib/content/view-models.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import LocationIcon from '~icons/mingcute/location-line';
	import PdfIcon from '~icons/mingcute/pdf-line';
	import SparklesIcon from '~icons/mingcute/sparkles-line';
	import TimeIcon from '~icons/mingcute/time-line';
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
	class="grid grid-cols-2 border-t border-border text-sm lg:grid-cols-4 [&_dt]:flex [&_dt]:items-center [&_dt]:gap-1.5 [&_dt]:font-mono [&_dt]:text-[0.68rem] [&_dt]:tracking-[0.14em] [&_dt]:text-faint [&_dt]:uppercase [&>div]:grid [&>div]:content-start [&>div]:gap-1 [&>div]:px-5 [&>div]:py-4 sm:[&>div]:px-8"
>
	{#if now}
		<div>
			<dt><BriefcaseIcon aria-hidden="true" /><span>Now</span></dt>
			<dd class="font-medium text-fg" data-now-role>{now.role}</dd>
			<dd class="text-muted" data-now-company>{now.company}</dd>
		</div>
	{/if}
	<div>
		<dt><LocationIcon aria-hidden="true" /><span>Based in</span></dt>
		<dd class="font-medium text-fg" data-now-location>{location}</dd>
		<dd class="flex items-center gap-1.5 font-mono text-xs text-muted">
			<TimeIcon aria-hidden="true" />
			<LocalTime {timezone} {locale} /> <span>local time</span>
		</dd>
	</div>
	{#if availability}
		<div>
			<dt><SparklesIcon aria-hidden="true" /><span>Status</span></dt>
			<dd class="font-medium text-fg">{availability}</dd>
		</div>
	{/if}
	{#if resumeLocales.length > 0}
		<div>
			<dt><PdfIcon aria-hidden="true" /><span>Résumé</span></dt>
			<dd class="text-muted">PDF download</dd>
			<dd><ResumeLinks locales={resumeLocales} /></dd>
		</div>
	{/if}
</dl>
