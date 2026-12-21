<!-- Contact links block (RF-011): copy email, mailto, LinkedIn, GitHub. -->
<script lang="ts">
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import CheckIcon from '~icons/mingcute/check-line';
	import CopyIcon from '~icons/mingcute/copy-2-line';
	import GithubIcon from '~icons/mingcute/github-line';
	import LinkedinIcon from '~icons/mingcute/linkedin-line';
	import MailIcon from '~icons/mingcute/mail-line';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import PillLink from './PillLink.svelte';

	interface Props {
		email: string;
		linkedinUrl: string;
		githubUrl: string;
	}

	let { email, linkedinUrl, githubUrl }: Props = $props();

	let copied = $state(false);
	let failed = $state(false);
	let reset: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		clearTimeout(reset);
		try {
			await navigator.clipboard.writeText(email);
			copied = true;
			failed = false;
		} catch {
			copied = false;
			failed = true;
		}
		reset = setTimeout(() => {
			copied = false;
			failed = false;
		}, 2500);
	}

	$effect(() => () => clearTimeout(reset));
</script>

<div class="grid gap-4">
	<div class="flex flex-wrap items-center gap-3">
		<PillLink href={`mailto:${email}`} rel="external" size="lg"
			><MailIcon aria-hidden="true" class="shrink-0" /><span>{email}</span></PillLink
		>
		<button type="button" class={buttonClasses('secondary', 'sm')} data-copy-email onclick={copy}>
			{#if copied}
				<CheckIcon aria-hidden="true" class="text-accent" />
				<span>Copied</span>
			{:else}
				<CopyIcon aria-hidden="true" />
				<span>Copy email</span>
			{/if}
		</button>
		<span class="sr-only" role="status">
			{#if copied}<span>Email address copied to the clipboard.</span>{:else if failed}<span
					>Could not copy. Select the address instead.</span
				>{/if}
		</span>
	</div>
	<div class="flex flex-wrap gap-2">
		<PillLink href={linkedinUrl} rel="me external noopener noreferrer" target="_blank"
			><LinkedinIcon aria-hidden="true" class="text-accent" /><span>LinkedIn</span><ArrowRightUpIcon
				aria-hidden="true"
				class="opacity-60"
			/></PillLink
		>
		<PillLink href={githubUrl} rel="me external noopener noreferrer" target="_blank"
			><GithubIcon aria-hidden="true" class="text-accent" /><span>GitHub</span><ArrowRightUpIcon
				aria-hidden="true"
				class="opacity-60"
			/></PillLink
		>
	</div>
</div>
