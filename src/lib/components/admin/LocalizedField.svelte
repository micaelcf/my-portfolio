<!--
	One localized field, EN and pt-BR side by side. "Translate to pt-BR" fills only this field's
	pt-BR draft value from the EN text; it never saves. Markdown bodies use MarkdownField.
-->
<script lang="ts">
	import type { Localized } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import SparklesIcon from '~icons/mingcute/sparkles-line';
	import { translateField } from './translate-field.ts';

	interface Props {
		value: Localized<string>;
		label: string;
		/** Doc path (`title`, `metrics.0.label`), used for element ids. */
		path: string;
		multiline?: boolean;
	}

	let { value = $bindable(), label, path, multiline = false }: Props = $props();

	const LOCALES = [
		{ locale: 'en', short: 'EN' },
		{ locale: 'pt-BR', short: 'pt-BR' }
	] as const;

	let translating = $state(false);

	async function translate() {
		translating = true;
		try {
			await translateField(value, 'plain', label);
		} finally {
			translating = false;
		}
	}
</script>

<fieldset class="grid gap-2" data-path={path}>
	<legend class="mb-1 text-sm font-medium text-fg">{label}</legend>
	<div class="grid gap-3 md:grid-cols-2">
		{#each LOCALES as { locale, short } (locale)}
			{@const id = `field-${path}-${locale}`}
			<div class="grid content-start gap-1.5" data-locale={locale}>
				<div class="flex min-h-8 items-center justify-between gap-2">
					<label for={id} class="font-mono text-xs text-muted">{short}</label>
					{#if locale === 'pt-BR'}
						<Button
							variant="ghost"
							size="sm"
							aria-label={`Translate ${label} to pt-BR`}
							disabled={translating || value.en.trim() === ''}
							onclick={translate}
							><SparklesIcon
								aria-hidden="true"
								class={translating ? 'motion-safe:animate-pulse' : ''}
							/><span>{translating ? 'Translating…' : 'Translate to pt-BR'}</span></Button
						>
					{/if}
				</div>
				{#if multiline}
					<Textarea
						{id}
						bind:value={value[locale]}
						aria-label={`${label} (${short})`}
						lang={locale}
						rows={4}
					/>
				{:else}
					<Input {id} bind:value={value[locale]} aria-label={`${label} (${short})`} lang={locale} />
				{/if}
			</div>
		{/each}
	</div>
</fieldset>
