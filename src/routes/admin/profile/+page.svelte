<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import ProfileEditor from '#lib/components/admin/editors/ProfileEditor.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { createEntry } from '#lib/remote/admin-content.remote.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let creating = $state(false);

	async function create() {
		creating = true;
		try {
			await createEntry({ kind: 'profile' });
			await invalidateAll();
		} catch {
			toast.error('The profile was not created');
		} finally {
			creating = false;
		}
	}
</script>

<svelte:head>
	<title>Profile · Backoffice</title>
</svelte:head>

{#if data.entry}
	{#key data.entry.id}
		<ProfileEditor entry={data.entry} home={data.home} />
	{/key}
{:else}
	<div class="grid justify-items-start gap-4">
		<h1 class="text-2xl font-semibold text-fg">Profile</h1>
		<p class="text-sm text-muted">There is no profile yet. The public site needs one to render.</p>
		<Button disabled={creating} onclick={create}>Create the profile</Button>
	</div>
{/if}
