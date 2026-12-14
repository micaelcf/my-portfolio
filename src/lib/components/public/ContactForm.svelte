<!--
	Public contact form (Q12–Q14). Validation runs client-side first through the remote form's
	`preflight` with the shared schema, so field errors appear inline without a request; the server
	re-validates everything. The fill-time token is fetched when the form scrolls into view (never
	from ISR HTML). Bots that trip the honeypot or the fill-time check see the same success state.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { track } from '#lib/analytics.ts';
	import { contactSchema } from '#lib/contact/schema.svelte.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { contactToken, sendContact } from '#lib/remote/contact.remote.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Label from '#lib/components/ui/Label.svelte';
	import Textarea from '#lib/components/ui/Textarea.svelte';

	interface Props {
		locale: Locale;
		/** Source of the fill-time token. Defaults to the `contactToken` remote query. */
		getToken?: () => Promise<string>;
	}

	let { locale, getToken = () => contactToken() }: Props = $props();

	/** Refetch well before the server's 2 h limit (measured on the client clock, no skew). */
	const TOKEN_MAX_AGE_MS = 90 * 60 * 1000;

	let token = $state('');
	let tokenReceivedAt = 0;
	let sent = $state(false);
	let failed = $state(false);

	const fields = sendContact.fields;

	async function loadToken() {
		token = await getToken();
		tokenReceivedAt = Date.now();
	}

	const loadWhenVisible: Attachment<HTMLFormElement> = (node) => {
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			observer.disconnect();
			// A failure here is retried on submit.
			loadToken().catch(() => {});
		});
		observer.observe(node);
		return () => observer.disconnect();
	};

	const form = $derived(
		sendContact.preflight(contactSchema()).enhance(async ({ element, submit }) => {
			failed = false;
			if (!token || Date.now() - tokenReceivedAt > TOKEN_MAX_AGE_MS) {
				// The form data was captured without a usable token: fetch one, then resubmit.
				try {
					await loadToken();
				} catch {
					failed = true;
					return;
				}
				await tick();
				element.requestSubmit();
				return;
			}
			try {
				// `.updates()` with nothing: a contact message changes no page data, skip invalidation.
				if (await submit().updates()) {
					sent = true;
					track('contact_submit');
				}
			} catch {
				failed = true;
			}
		})
	);

	const errorId = (name: string) => `contact-${name}-error`;
</script>

{#snippet fieldError(name: string, issues: { message: string }[] | undefined)}
	{#if issues?.length}
		<p id={errorId(name)} class="text-sm text-red-700 dark:text-red-400">{issues[0].message}</p>
	{/if}
{/snippet}

{#if sent}
	<p role="status" class="rounded-lg border border-border bg-surface p-4 text-fg">
		Thanks — I'll reply within a few days.
	</p>
{:else}
	<form {...form} {@attach loadWhenVisible} novalidate class="grid gap-4">
		<input {...fields.locale.as('hidden', locale)} />
		<input {...fields.token.as('hidden', token)} />

		<!-- Honeypot: invisible to people and assistive tech, filled by naive bots. -->
		<div class="sr-only" aria-hidden="true">
			<label for="contact-website">Website</label>
			<input id="contact-website" {...fields.website.as('text')} tabindex="-1" autocomplete="off" />
		</div>

		<div class="grid gap-1.5">
			<Label for="contact-name">Name</Label>
			<Input
				id="contact-name"
				autocomplete="name"
				{...fields.name.as('text')}
				aria-describedby={fields.name.issues()?.length ? errorId('name') : undefined}
			/>
			{@render fieldError('name', fields.name.issues())}
		</div>

		<div class="grid gap-1.5">
			<Label for="contact-email">Email</Label>
			<Input
				id="contact-email"
				autocomplete="email"
				{...fields.email.as('email')}
				aria-describedby={fields.email.issues()?.length ? errorId('email') : undefined}
			/>
			{@render fieldError('email', fields.email.issues())}
		</div>

		<div class="grid gap-1.5">
			<Label for="contact-message">Message</Label>
			<Textarea
				id="contact-message"
				rows={6}
				{...fields.message.as('text')}
				aria-describedby={fields.message.issues()?.length ? errorId('message') : undefined}
			/>
			{@render fieldError('message', fields.message.issues())}
		</div>

		{#each fields.issues() ?? [] as issue (issue.message)}
			<p role="alert" class="text-sm text-red-700 dark:text-red-400">{issue.message}</p>
		{/each}
		{#if failed}
			<p role="alert" class="text-sm text-red-700 dark:text-red-400">
				Something went wrong. Please try again.
			</p>
		{/if}

		<div>
			<Button type="submit" disabled={sendContact.pending > 0}>
				{sendContact.pending > 0 ? 'Sending…' : 'Send message'}
			</Button>
		</div>
	</form>
{/if}
