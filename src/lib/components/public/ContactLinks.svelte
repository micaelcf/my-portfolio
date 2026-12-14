<!-- Contact links block (RF-011): copy email, mailto, LinkedIn, GitHub. -->
<script lang="ts">
	import { buttonClasses } from '#lib/components/ui/variants.ts';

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
		<a
			href={`mailto:${email}`}
			rel="external"
			class="text-xl font-semibold tracking-tight text-accent underline-offset-4 hover:underline sm:text-2xl"
			>{email}</a
		>
		<button type="button" class={buttonClasses('secondary', 'sm')} data-copy-email onclick={copy}>
			{#if copied}
				<span>Copied</span>
			{:else}
				<span>Copy email</span>
			{/if}
		</button>
		<span class="sr-only" role="status">
			{#if copied}<span>Email address copied to the clipboard.</span>{:else if failed}<span
					>Could not copy. Select the address instead.</span
				>{/if}
		</span>
	</div>
	<div class="flex flex-wrap gap-4 text-sm">
		<a
			href={linkedinUrl}
			rel="external noopener noreferrer"
			target="_blank"
			class="text-muted transition-colors duration-150 hover:text-accent">LinkedIn ↗</a
		>
		<a
			href={githubUrl}
			rel="external noopener noreferrer"
			target="_blank"
			class="text-muted transition-colors duration-150 hover:text-accent">GitHub ↗</a
		>
	</div>
</div>
