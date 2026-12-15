<script lang="ts">
	import type { RemoteFormField } from '$app/server';
	import { toast } from 'svelte-sonner';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Label from '#lib/components/ui/Label.svelte';
	import {
		getIntegrations,
		saveOpenAI,
		saveResend,
		testConnection
	} from '#lib/remote/admin-integrations.remote.ts';
	import CheckCircleIcon from '~icons/mingcute/check-circle-line';
	import CloseCircleIcon from '~icons/mingcute/close-circle-line';
	import LinkIcon from '~icons/mingcute/link-line';
	import MailIcon from '~icons/mingcute/mail-line';
	import SaveIcon from '~icons/mingcute/save-line';
	import SparklesIcon from '~icons/mingcute/sparkles-line';

	type Kind = 'openai' | 'resend';

	const integrations = $derived(await getIntegrations());
	const openai = $derived(integrations.find((i) => i.kind === 'openai'));
	const resend = $derived(integrations.find((i) => i.kind === 'resend'));

	const LABEL: Record<Kind, string> = { openai: 'OpenAI-compatible', resend: 'Resend' };

	let testing = $state<Kind | null>(null);
	let results = $state<Partial<Record<Kind, { ok: boolean; status: number }>>>({});

	/** Clears the key field after a save, so the new key does not linger in the DOM. */
	function enhanced(kind: Kind) {
		return async ({
			submit,
			element
		}: {
			submit: () => Promise<boolean>;
			element: HTMLFormElement;
		}) => {
			try {
				if (await submit()) {
					element.reset();
					toast.success(`${LABEL[kind]} settings saved`);
				} else {
					toast.error('Check the highlighted fields');
				}
			} catch {
				toast.error(`Saving ${LABEL[kind]} settings failed`);
			}
		};
	}

	async function test(kind: Kind) {
		testing = kind;
		try {
			const result = await testConnection(kind);
			results[kind] = result;
			if (result.ok) toast.success(`${LABEL[kind]}: connected (HTTP ${result.status})`);
			else toast.error(`${LABEL[kind]}: connection failed (status ${result.status})`);
		} catch {
			toast.error(`Testing ${LABEL[kind]} failed`);
		} finally {
			testing = null;
		}
	}
</script>

<svelte:head>
	<title>Integrations · Backoffice</title>
</svelte:head>

<!-- `last4` is undefined when no key is stored and `''` for a stored key too short to hint at. -->
{#snippet keyField(field: RemoteFormField<string>, last4: string | undefined, id: string)}
	<div class="flex flex-col gap-1.5">
		<Label for={id}>API key</Label>
		<p class="text-xs text-muted" data-testid="key-status">
			{#if last4 !== undefined}
				Stored key: <span class="font-mono">••••{last4}</span>. Leave blank to keep it.
			{:else}
				No key stored yet.
			{/if}
		</p>
		<Input
			{id}
			{...field.as('password')}
			autocomplete="off"
			placeholder={last4 === undefined ? 'Paste the key' : 'Replace key'}
		/>
		{#each field.issues() ?? [] as issue (issue.message)}
			<p class="text-sm text-red-500">{issue.message}</p>
		{/each}
	</div>
{/snippet}

{#snippet testRow(kind: Kind, configured: boolean)}
	{@const result = results[kind]}
	<div class="flex flex-wrap items-center gap-3">
		<Button
			variant="secondary"
			size="sm"
			disabled={!configured || testing !== null}
			onclick={() => test(kind)}
		>
			<LinkIcon aria-hidden="true" />
			<span>{testing === kind ? 'Testing…' : 'Test connection'}</span>
		</Button>
		{#if result}
			<p
				role="status"
				class={[
					'inline-flex items-center gap-1.5 text-sm',
					result.ok ? 'text-accent-2' : 'text-red-500'
				]}
			>
				{#if result.ok}
					<CheckCircleIcon aria-hidden="true" />
				{:else}
					<CloseCircleIcon aria-hidden="true" />
				{/if}
				<span>{result.ok ? 'Connected' : 'Failed'} · status {result.status}</span>
			</p>
		{/if}
	</div>
{/snippet}

<div class="flex max-w-2xl flex-col gap-8">
	<header>
		<h1 class="text-2xl font-semibold text-fg">Integrations</h1>
		<p class="text-sm text-muted">
			Keys are encrypted at rest and never shown again; only the last four characters of a long key
			are.
		</p>
	</header>

	<section
		class="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
		aria-labelledby="openai-title"
	>
		<h2 id="openai-title" class="flex items-center gap-2 text-lg font-semibold text-fg">
			<SparklesIcon aria-hidden="true" />
			<span>OpenAI-compatible (AI translate)</span>
		</h2>
		<form {...saveOpenAI.enhance(enhanced('openai'))} class="flex flex-col gap-4">
			<div class="flex flex-col gap-1.5">
				<Label for="openai-base-url">Base URL</Label>
				<Input
					id="openai-base-url"
					{...saveOpenAI.fields.baseUrl.as('url', openai?.config.baseUrl ?? '')}
					placeholder="https://api.openai.com/v1"
				/>
				{#each saveOpenAI.fields.baseUrl.issues() ?? [] as issue (issue.message)}
					<p class="text-sm text-red-500">{issue.message}</p>
				{/each}
			</div>
			<div class="flex flex-col gap-1.5">
				<Label for="openai-model">Model</Label>
				<Input
					id="openai-model"
					{...saveOpenAI.fields.model.as('text', openai?.config.model ?? '')}
					placeholder="gpt-4o-mini"
				/>
				{#each saveOpenAI.fields.model.issues() ?? [] as issue (issue.message)}
					<p class="text-sm text-red-500">{issue.message}</p>
				{/each}
			</div>
			{@render keyField(saveOpenAI.fields._apiKey, openai?.secretLast4, 'openai-key')}
			<Button type="submit" class="self-start" disabled={!!saveOpenAI.pending}
				><SaveIcon aria-hidden="true" /><span>Save</span></Button
			>
		</form>
		{@render testRow('openai', !!openai)}
	</section>

	<section
		class="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
		aria-labelledby="resend-title"
	>
		<h2 id="resend-title" class="flex items-center gap-2 text-lg font-semibold text-fg">
			<MailIcon aria-hidden="true" />
			<span>Resend (contact emails)</span>
		</h2>
		<form {...saveResend.enhance(enhanced('resend'))} class="flex flex-col gap-4">
			<div class="flex flex-col gap-1.5">
				<Label for="resend-from">From address</Label>
				<Input
					id="resend-from"
					{...saveResend.fields.fromAddress.as('text', resend?.config.fromAddress ?? '')}
					placeholder="Portfolio <contact@example.com>"
				/>
				{#each saveResend.fields.fromAddress.issues() ?? [] as issue (issue.message)}
					<p class="text-sm text-red-500">{issue.message}</p>
				{/each}
			</div>
			<div class="flex flex-col gap-1.5">
				<Label for="resend-to">To address</Label>
				<Input
					id="resend-to"
					{...saveResend.fields.toAddress.as('email', resend?.config.toAddress ?? '')}
					placeholder="me@example.com"
				/>
				{#each saveResend.fields.toAddress.issues() ?? [] as issue (issue.message)}
					<p class="text-sm text-red-500">{issue.message}</p>
				{/each}
			</div>
			{@render keyField(saveResend.fields._apiKey, resend?.secretLast4, 'resend-key')}
			<Button type="submit" class="self-start" disabled={!!saveResend.pending}
				><SaveIcon aria-hidden="true" /><span>Save</span></Button
			>
		</form>
		{@render testRow('resend', !!resend)}
	</section>
</div>
