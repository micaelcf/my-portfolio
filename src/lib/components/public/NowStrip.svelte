<!--
	Now strip, the hero's bottom edge (RF-051): current role, location + local time, status, résumé,
	then a band of metrics that count up on first view. The static metrics come with the page; the
	two GitHub ones are fetched after hydration and simply stay out when GitHub is unavailable.
	Years are counted from the career start on the current clock: the server's at render time, then
	the visitor's once hydrated, so a page cached across an anniversary still shows the right number.
-->
<script lang="ts">
	import * as v from 'valibot';
	import type { HomeVM } from '#lib/content/view-models.ts';
	import { yearsSince } from '#lib/content/years.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import BriefcaseIcon from '~icons/mingcute/briefcase-line';
	import GithubIcon from '~icons/mingcute/github-line';
	import LocationIcon from '~icons/mingcute/location-line';
	import PdfIcon from '~icons/mingcute/pdf-line';
	import SparklesIcon from '~icons/mingcute/sparkles-line';
	import TimeIcon from '~icons/mingcute/time-line';
	import CountUp from './CountUp.svelte';
	import LocalTime from './LocalTime.svelte';
	import ResumeLinks from './ResumeLinks.svelte';

	interface Props {
		now: HomeVM['now'];
		location: string;
		timezone: string;
		availability: string | null;
		resumeLocales: Locale[];
		stats: HomeVM['stats'];
		locale: Locale;
	}

	let { now, location, timezone, availability, resumeLocales, stats, locale }: Props = $props();

	/** Delay between consecutive tiles starting to count, ms. */
	const STAGGER_MS = 120;

	const today = new Date();
	const years = $derived(stats.since === null ? 0 : yearsSince(stats.since, today));

	const githubStats = v.object({ contributions: v.number(), publicRepos: v.number() });

	/** `loading` reserves the two GitHub tiles; null removes them (no token, GitHub down). */
	let github = $state<v.InferOutput<typeof githubStats> | 'loading' | null>('loading');

	/** Asks for the live GitHub numbers once the band is in the DOM (never during SSR). */
	function loadGithub() {
		const controller = new AbortController();
		void fetch('/api/github', { signal: controller.signal })
			.then(async (res) => {
				// Read or cancel the body either way: an unread 503 body keeps the request open.
				if (!res.ok) await res.body?.cancel();
				const parsed = v.safeParse(githubStats, res.ok ? await res.json() : null);
				github = parsed.success ? parsed.output : null;
			})
			.catch(() => {
				if (!controller.signal.aborted) github = null;
			});
		return () => controller.abort();
	}
</script>

<div data-now-strip class="text-sm">
	<dl
		class="grid grid-cols-2 border-t border-border lg:grid-cols-4 [&_dt]:flex [&_dt]:items-center [&_dt]:gap-1.5 [&_dt]:font-mono [&_dt]:text-[0.68rem] [&_dt]:tracking-[0.14em] [&_dt]:text-faint [&_dt]:uppercase [&>div]:grid [&>div]:content-start [&>div]:gap-1 [&>div]:px-5 [&>div]:py-4 sm:[&>div]:px-8"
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

	<!-- Tiles grow to fill their row, so a collapsed GitHub pair leaves no hole. -->
	<dl
		{@attach loadGithub}
		data-now-metrics
		class="flex flex-wrap border-t border-border [&_dd]:order-first [&_dd]:text-[clamp(1.75rem,2.4vw,2.25rem)] [&_dd]:leading-none [&_dd]:font-semibold [&_dd]:tracking-[-0.03em] [&_dd]:text-accent [&_dt]:flex [&_dt]:items-center [&_dt]:gap-1.5 [&_dt]:text-xs [&_dt]:text-muted [&>div]:flex [&>div]:grow [&>div]:basis-1/2 [&>div]:flex-col [&>div]:gap-2 [&>div]:px-5 [&>div]:py-4 sm:[&>div]:basis-1/3 sm:[&>div]:px-8 lg:[&>div]:basis-1/5"
	>
		{#if github !== null}
			<div data-metric="contributions" data-github-metric aria-busy={github === 'loading'}>
				<dt><GithubIcon aria-hidden="true" /><span>Contributions in the last year</span></dt>
				<dd>
					{#if github === 'loading'}
						<span class="skeleton"></span>
					{:else}
						<CountUp value={github.contributions} {locale} />
					{/if}
				</dd>
			</div>
			<div data-metric="repos" data-github-metric aria-busy={github === 'loading'}>
				<dt><GithubIcon aria-hidden="true" /><span>Public repositories</span></dt>
				<dd>
					{#if github === 'loading'}
						<span class="skeleton"></span>
					{:else}
						<CountUp value={github.publicRepos} {locale} delay={STAGGER_MS} />
					{/if}
				</dd>
			</div>
		{/if}
		<div data-metric="years">
			<dt>Years building software</dt>
			<dd><CountUp value={years} suffix="+" {locale} delay={2 * STAGGER_MS} /></dd>
		</div>
		<div data-metric="companies">
			<dt>Companies worked with</dt>
			<dd><CountUp value={stats.companies} {locale} delay={3 * STAGGER_MS} /></dd>
		</div>
		<div data-metric="case-studies">
			<dt>Published case studies</dt>
			<dd><CountUp value={stats.caseStudies} {locale} delay={4 * STAGGER_MS} /></dd>
		</div>
	</dl>
</div>

<style>
	/* Holds the number's exact height (1em at line-height 1) while GitHub answers. */
	.skeleton {
		display: inline-block;
		vertical-align: top;
		width: 3.5ch;
		height: 1em;
		border-radius: 0.25rem;
		background: var(--surface-2);
	}

	@media (prefers-reduced-motion: no-preference) {
		.skeleton {
			animation: pulse 1.6s ease-in-out infinite;
		}
	}

	@keyframes pulse {
		50% {
			opacity: 0.45;
		}
	}

	/* Without scripting the request never happens: no placeholders that would never fill. */
	@media (scripting: none) {
		[data-github-metric] {
			display: none;
		}
	}
</style>
