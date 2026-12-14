<!-- Multi-line text field. Spread remote-form field props or bind `value`. -->
<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { fieldClasses } from './variants.ts';

	let { value = $bindable(), class: className, ...rest }: HTMLTextareaAttributes = $props();
</script>

<textarea bind:value class={[fieldClasses, 'min-h-32 resize-y', className]} {...rest}></textarea>
