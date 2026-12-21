<!--
	Public contact form (Q12–Q14). Validation runs client-side first through the remote form's
	`preflight` with the shared schema, so field errors appear inline without a request; the server
	re-validates everything. Bots that trip the honeypot or the fill-time check see the same success
	state, so the form must never submit a token the server would reject:
	- the token is fetched when the form scrolls into view (never from ISR HTML) and refreshed every
	  hour while the form stays open;
	- a submit with a missing, old or too young token fetches a new one if needed, waits until it is
	  old enough (pending state), then submits;
	- without JavaScript there is no token at all, so the form only renders after hydration and
	  no-JS visitors get a notice pointing at the email link above instead of a form that would
	  silently drop their message.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { track } from '#lib/analytics.ts';
	import { MAX_FILL_MS, MIN_FILL_MS } from '#lib/contact/fill-time.ts';
	import { contactSchema } from '#lib/contact/schema.svelte.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { contactToken, sendContact } from '#lib/remote/contact.remote.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Label from '#lib/components/ui/Label.svelte';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import SendIcon from '~icons/mingcute/send-plane-line';

	interface Props {
		locale: Locale;
		/** Mints a fresh fill-time token. Defaults to the `contactToken` remote command. */
		getToken?: () => Promise<string>;
	}

	let { locale, getToken = () => contactToken() }: Props = $props();

	/** Refresh cadence while the form is open, well inside the server's 2 h maximum. */
	const REFRESH_EVERY_MS = 60 * 60 * 1000;
	/** Ages are measured from receipt on the client clock (no skew); network latency only makes the
	 * server-side age larger, so these margins keep both bounds safe. */
	const SUBMIT_MIN_AGE_MS = MIN_FILL_MS + 1_000;
	const SUBMIT_MAX_AGE_MS = MAX_FILL_MS - 30 * 60 * 1000;

	let hydrated = $state(false);
	let token = $state('');
	let tokenReceivedAt = 0;
	let sent = $state(false);
	let failed = $state(false);

	const fields = sendContact.fields;

	onMount(() => {
		hydrated = true;
	});

	async function loadToken() {
		token = await getToken();
		tokenReceivedAt = Date.now();
	}

	const loadWhenVisible: Attachment<HTMLFormElement> = (node) => {
		let refresh: ReturnType<typeof setInterval> | undefined;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			observer.disconnect();
			// Failures here are retried on submit.
			loadToken().catch(() => {});
			refresh = setInterval(() => loadToken().catch(() => {}), REFRESH_EVERY_MS);
		});
		observer.observe(node);
		return () => {
			observer.disconnect();
			clearInterval(refresh);
		};
	};

	const form = $derived(
		sendContact.preflight(contactSchema()).enhance(async ({ element, submit }) => {
			failed = false;
			const age = Date.now() - tokenReceivedAt;
			if (!token || age > SUBMIT_MAX_AGE_MS || age < SUBMIT_MIN_AGE_MS) {
				// The captured form data carries no token the server would accept (missing, stale after
				// a sleeping tab, or too young): get a usable one, then submit again. Kit keeps the form
				// pending (button disabled, "Sending…") for as long as this callback runs.
				try {
					if (!token || age > SUBMIT_MAX_AGE_MS) await loadToken();
					const oldEnough = Promise.withResolvers<void>();
					setTimeout(oldEnough.resolve, SUBMIT_MIN_AGE_MS - (Date.now() - tokenReceivedAt));
					await oldEnough.promise;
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

<noscript>
	<p class="rounded-lg border border-border bg-surface p-4 text-fg">
		The contact form needs JavaScript. Please write to me using the email address above.
	</p>
</noscript>

{#if sent}
	<p role="status" class="rounded-lg border border-border bg-surface p-4 text-fg">
		Thanks — I'll reply within a few days.
	</p>
{:else if hydrated}
	<form {...form} {@attach loadWhenVisible} novalidate class="grid gap-4">
		<input {...fields.locale.as('hidden', locale)} />
		<input {...fields.token.as('hidden', token)} />

		<!-- Honeypot: inert (no focus, hidden from assistive tech), filled by naive bots. Should it
			 ever surface (no CSS, a reader mode), its label says what to do. Inert fields still submit. -->
		<div class="sr-only" inert>
			<label for="contact-website">Leave this field empty</label>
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
				<SendIcon aria-hidden="true" />
				<span>{sendContact.pending > 0 ? 'Sending…' : 'Send message'}</span>
			</Button>
		</div>
	</form>
{/if}
