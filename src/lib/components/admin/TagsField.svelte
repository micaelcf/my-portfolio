<!-- A list of short strings (stack, skills) edited as comma-separated text. -->
<script lang="ts">
	import Input from '#lib/components/ui/Input.svelte';

	let { value = $bindable(), label, id }: { value: string[]; label: string; id: string } = $props();

	const parse = (text: string) =>
		text
			.split(',')
			.map((part) => part.trim())
			.filter((part) => part !== '');

	// While focused, the input shows exactly what is typed ("Svelte, "); otherwise the list.
	let typing = $state<string | null>(null);
</script>

<div class="grid content-start gap-1.5">
	<label for={id} class="text-sm font-medium text-fg">{label}</label>
	<Input
		{id}
		bind:value={
			() => typing ?? value.join(', '), (next: string) => ((typing = next), (value = parse(next)))
		}
		onblur={() => (typing = null)}
		aria-describedby={`${id}-hint`}
	/>
	<p id={`${id}-hint`} class="text-xs text-muted">Separate items with commas.</p>
</div>
