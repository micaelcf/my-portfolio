<!-- Text input. Spread remote-form field props (`{...field.as('email')}`) or bind `value`. -->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { fieldClasses } from './variants.ts';

	let { value = $bindable(), class: className, ...rest }: HTMLInputAttributes = $props();
</script>

<input bind:value class={[fieldClasses, 'h-10', className]} {...rest} />
