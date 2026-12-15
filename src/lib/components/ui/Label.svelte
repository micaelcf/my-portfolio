<!-- Form label. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLLabelAttributes } from 'svelte/elements';

	interface Props extends HTMLLabelAttributes {
		children: Snippet;
	}

	let { class: className, children, ...rest }: Props = $props();
</script>

<label class={['text-sm font-medium text-fg', className]} {...rest}>{@render children()}</label>
