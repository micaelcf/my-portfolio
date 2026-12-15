<script lang="ts">
	import { AlertDialog } from 'bits-ui';
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/ui/Button.svelte';
	import Pill from '#lib/components/ui/Pill.svelte';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import {
		deleteMessage,
		getMessage,
		listMessages,
		markRead,
		setArchived
	} from '#lib/remote/admin-inbox.remote.ts';
	import ArchiveIcon from '~icons/mingcute/archive-line';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import DeleteIcon from '~icons/mingcute/delete-2-line';
	import MailSendIcon from '~icons/mingcute/mail-send-line';
	import UnarchiveIcon from '~icons/mingcute/unarchive-line';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const query = $derived(getMessage(params.id));
	const message = $derived(await query);

	let confirmingDelete = $state(false);

	/** Both list views, refreshed in the same flight as each mutation. */
	const lists = () => [listMessages({ archived: false }), listMessages({ archived: true })];

	// Opening a message marks it read (contract/contact.md). `untrack`: a command call reads and
	// writes its own `pending` state, which would otherwise re-run this effect forever.
	$effect(() => {
		if (message.read) return;
		const id = message.id;
		untrack(() =>
			markRead(id)
				.updates(...lists())
				.catch(() => toast.error('Could not mark the message as read'))
		);
	});

	async function toggleArchived() {
		const archived = !message.archived;
		try {
			// The server refreshes `getMessage(id)` itself.
			await setArchived({ id: message.id, archived }).updates(...lists());
			toast.success(archived ? 'Message archived' : 'Message moved back to the inbox');
		} catch {
			toast.error('Updating the message failed');
		}
	}

	async function remove() {
		confirmingDelete = false;
		try {
			await deleteMessage(message.id).updates(...lists());
			toast.success('Message deleted');
			await goto(resolve('/admin/inbox'));
		} catch {
			toast.error('Deleting the message failed');
		}
	}

	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeStyle: 'short' });
</script>

<svelte:head>
	<title>Message from {message.name} · Backoffice</title>
</svelte:head>

<article class="flex max-w-3xl flex-col gap-6">
	<a
		class="inline-flex items-center gap-1.5 self-start text-sm text-muted hover:text-fg"
		href={resolve('/admin/inbox')}><ArrowLeftIcon aria-hidden="true" /><span>Back to inbox</span></a
	>

	<header class="flex flex-col gap-2">
		<h1 class="text-2xl font-semibold text-fg">{message.name}</h1>
		<p class="text-sm text-muted">
			<a class="underline underline-offset-2" href={`mailto:${message.email}`}>{message.email}</a>
			· <time datetime={message.createdAt}>{dateFormat.format(new Date(message.createdAt))}</time>
			· {message.locale}
		</p>
		<div class="flex flex-wrap gap-2">
			{#if !message.notified}
				<Pill>email not sent</Pill>
			{/if}
			{#if message.archived}
				<Pill>Archived</Pill>
			{/if}
		</div>
	</header>

	<p class="rounded-lg border border-border bg-surface p-4 whitespace-pre-wrap text-fg">
		{message.message}
	</p>

	<div class="flex flex-wrap gap-2">
		<Button
			href={`mailto:${message.email}?subject=${encodeURIComponent('Re: your message')}`}
			size="sm"
		>
			<MailSendIcon aria-hidden="true" />
			<span>Reply by email</span>
		</Button>
		<Button variant="secondary" size="sm" onclick={toggleArchived}>
			{#if message.archived}
				<UnarchiveIcon aria-hidden="true" />
				<span>Unarchive</span>
			{:else}
				<ArchiveIcon aria-hidden="true" />
				<span>Archive</span>
			{/if}
		</Button>
		<Button variant="secondary" size="sm" onclick={() => (confirmingDelete = true)}>
			<DeleteIcon aria-hidden="true" />
			<span>Delete</span>
		</Button>
	</div>
</article>

<AlertDialog.Root bind:open={confirmingDelete}>
	<AlertDialog.Portal>
		<AlertDialog.Overlay class="fixed inset-0 z-40 bg-black/60" />
		<AlertDialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[min(28rem,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-surface p-6 shadow-xl"
		>
			<AlertDialog.Title class="text-lg font-semibold text-fg"
				>Delete this message?</AlertDialog.Title
			>
			<AlertDialog.Description class="mt-2 text-sm text-muted">
				The message from {message.name} will be permanently deleted. This cannot be undone.
			</AlertDialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<AlertDialog.Cancel class={buttonClasses('ghost', 'sm')}>Cancel</AlertDialog.Cancel>
				<AlertDialog.Action class={buttonClasses('primary', 'sm')} onclick={remove}>
					Delete
				</AlertDialog.Action>
			</div>
		</AlertDialog.Content>
	</AlertDialog.Portal>
</AlertDialog.Root>
