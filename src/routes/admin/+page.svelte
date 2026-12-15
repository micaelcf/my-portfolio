<script lang="ts">
	import { resolve } from '$app/paths';
	import { toast } from 'svelte-sonner';
	import type { EntryKind } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import { LOCALES } from '#lib/i18n/locale.ts';
	import { revalidateEverything, type EntryRow } from '#lib/remote/admin-content.remote.ts';
	import { LIST_TOAST_MS } from '#lib/components/admin/notify.ts';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import InboxIcon from '~icons/mingcute/inbox-line';
	import PdfIcon from '~icons/mingcute/pdf-line';
	import RefreshIcon from '~icons/mingcute/refresh-2-line';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const KIND_LABEL: Record<EntryKind, string> = {
		project: 'Project',
		experience: 'Experience',
		education: 'Education',
		certification: 'Certification',
		skill_group: 'Skill group',
		testimonial: 'Testimonial',
		profile: 'Profile'
	};

	function editHref(row: EntryRow): string {
		switch (row.kind) {
			case 'project':
				return resolve('/admin/projects/[id]', { id: row.id });
			case 'experience':
				return resolve('/admin/experiences/[id]', { id: row.id });
			case 'education':
				return resolve('/admin/education/[id]', { id: row.id });
			case 'certification':
				return resolve('/admin/certifications/[id]', { id: row.id });
			case 'skill_group':
				return resolve('/admin/skills/[id]', { id: row.id });
			case 'testimonial':
				return resolve('/admin/testimonials/[id]', { id: row.id });
			case 'profile':
				return resolve('/admin/profile');
		}
	}

	const staleLocales = $derived(LOCALES.filter((locale) => data.dashboard.staleResume[locale]));

	let revalidating = $state(false);

	async function revalidate() {
		revalidating = true;
		try {
			const { failed } = await revalidateEverything();
			if (failed.length === 0) {
				toast.success('Every public page was revalidated');
			} else {
				toast.error(`Revalidation failed for ${failed.length} page(s)`, {
					description: failed.join(', '),
					duration: LIST_TOAST_MS
				});
			}
		} catch {
			toast.error('Revalidation could not run: the server reported an error');
		} finally {
			revalidating = false;
		}
	}

	const card = 'grid content-start gap-3 rounded-lg border border-border bg-surface p-5';
</script>

<svelte:head>
	<title>Dashboard · Backoffice</title>
</svelte:head>

<div class="grid gap-6">
	<header class="flex flex-wrap items-center justify-between gap-4">
		<h1 class="text-2xl font-semibold text-fg">Dashboard</h1>
		<Button variant="secondary" disabled={revalidating} onclick={revalidate}
			><RefreshIcon
				aria-hidden="true"
				class={revalidating ? 'motion-safe:animate-spin' : ''}
			/><span>{revalidating ? 'Revalidating…' : 'Revalidate everything'}</span></Button
		>
	</header>

	<div class="grid gap-4 md:grid-cols-2">
		<section class={card} aria-labelledby="inbox-heading">
			<h2 id="inbox-heading" class="flex items-center gap-2 text-sm font-semibold text-fg">
				<InboxIcon aria-hidden="true" /><span>Inbox</span>
			</h2>
			<p class="flex items-baseline gap-2">
				<span class="text-3xl font-semibold text-fg" data-testid="unread-count"
					>{data.dashboard.unread}</span
				>
				<span class="text-sm text-muted"
					>unread {data.dashboard.unread === 1 ? 'message' : 'messages'}</span
				>
			</p>
			<a
				href={resolve('/admin/inbox')}
				class="inline-flex items-center gap-1.5 justify-self-start text-sm text-accent hover:underline"
				><span>Open the inbox</span><ArrowRightIcon aria-hidden="true" /></a
			>
		</section>

		<section class={card} aria-labelledby="resume-heading">
			<h2 id="resume-heading" class="flex items-center gap-2 text-sm font-semibold text-fg">
				<PdfIcon aria-hidden="true" /><span>Résumé PDFs</span>
			</h2>
			{#if staleLocales.length === 0}
				<p class="text-sm text-muted">No résumé is older than the published content.</p>
			{:else}
				<ul class="grid gap-2">
					{#each staleLocales as locale (locale)}
						<li
							role="alert"
							data-testid={`stale-resume-${locale}`}
							class="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm text-fg"
						>
							The {locale === 'en' ? 'EN' : 'pt-BR'} résumé is stale: content was published after it was
							uploaded.
						</li>
					{/each}
				</ul>
			{/if}
			<a
				href={resolve('/admin/resume')}
				class="inline-flex items-center gap-1.5 justify-self-start text-sm text-accent hover:underline"
				><span>Manage résumés</span><ArrowRightIcon aria-hidden="true" /></a
			>
		</section>
	</div>

	<section class={card} aria-labelledby="changes-heading">
		<h2 id="changes-heading" class="text-sm font-semibold text-fg">
			Unpublished changes ({data.dashboard.changes.length})
		</h2>
		{#if data.dashboard.changes.length === 0}
			<p class="text-sm text-muted">Everything is published.</p>
		{:else}
			<ul class="grid gap-1" data-testid="unpublished-changes">
				{#each data.dashboard.changes as row (row.id)}
					<li class="flex flex-wrap items-center gap-3 text-sm">
						<span class="w-28 text-xs text-faint">{KIND_LABEL[row.kind]}</span>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- editHref returns resolve() output -->
						<a href={editHref(row)} class="font-medium text-fg hover:underline">{row.label}</a>
						<span class="text-xs text-muted"
							>{row.status === 'draft' ? 'never published' : 'changed since publish'}</span
						>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
