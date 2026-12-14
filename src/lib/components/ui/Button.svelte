<!--
	Button with primary / secondary / ghost looks. Pass `href` (already resolved by the caller) to
	render a link styled as a button.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { buttonClasses, type ButtonSize, type ButtonVariant } from './variants.ts';

	type Common = { variant?: ButtonVariant; size?: ButtonSize; children: Snippet };
	type Props =
		| (Common & HTMLAnchorAttributes & { href: string })
		| (Common & HTMLButtonAttributes & { href?: undefined });

	let { variant = 'primary', size = 'md', class: className, children, ...rest }: Props = $props();

	const classes = $derived([buttonClasses(variant, size), className]);
</script>

{#if rest.href !== undefined}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass a resolved href -->
	<a class={classes} {...rest as HTMLAnchorAttributes}>{@render children()}</a>
{:else}
	<button type="button" class={classes} {...rest as HTMLButtonAttributes}
		>{@render children()}</button
	>
{/if}
