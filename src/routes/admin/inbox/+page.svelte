<script lang="ts">
	import { resolve } from '$app/paths';
	import { listMessages } from '#lib/remote/admin-inbox.remote.ts';
	import ArchiveIcon from '~icons/mingcute/archive-line';
	import InboxIcon from '~icons/mingcute/inbox-line';
	import MailXIcon from '~icons/mingcute/mail-x-line';

	let archived = $state(false);
	const messages = $derived(listMessages({ archived }));

	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head>
	<title>Inbox · Backoffice</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<h1 class="text-2xl font-semibold text-fg">Inbox</h1>
		<div class="flex gap-1 rounded-full border border-border p-1" role="group" aria-label="Filter">
			{#each [{ value: false, label: 'Inbox', icon: InboxIcon }, { value: true, label: 'Archived', icon: ArchiveIcon }] as filter (filter.label)}
				<button
					type="button"
					class={[
						'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm',
						archived === filter.value ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
					]}
					aria-pressed={archived === filter.value}
					onclick={() => (archived = filter.value)}
				>
					<filter.icon aria-hidden="true" />
					<span>{filter.label}</span>
				</button>
			{/each}
		</div>
	</header>

	{#if (await messages).length === 0}
		<p class="text-muted">{archived ? 'No archived messages.' : 'No messages.'}</p>
	{:else}
		<ul
			class="divide-y divide-border rounded-lg border border-border bg-surface"
			aria-label="Messages"
		>
			{#each await messages as item (item.id)}
				<li data-message-id={item.id} data-unread={!item.read}>
					<a
						href={resolve('/admin/inbox/[id]', { id: item.id })}
						class={[
							'flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface-2',
							item.read ? 'font-normal text-muted' : 'font-bold text-fg'
						]}
					>
						{#if !item.read}<span class="sr-only">Unread:</span>{/if}
						<span class="min-w-40 truncate">{item.name}</span>
						<span class="truncate text-sm">{item.email}</span>
						{#if !item.notified}
							<span
								class="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-fg"
							>
								<MailXIcon aria-hidden="true" />
								<span>email not sent</span>
							</span>
						{/if}
						<time class="ml-auto text-xs font-normal text-muted" datetime={item.createdAt}>
							{dateFormat.format(new Date(item.createdAt))}
						</time>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
