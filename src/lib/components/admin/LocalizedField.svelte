<!--
	One localized field, EN and pt-BR side by side. "Translate to pt-BR" fills only this field's
	pt-BR draft value from the EN text; it never saves.
-->
<script lang="ts">
	import type { Localized } from '#lib/content/docs.ts';
	import { toast } from 'svelte-sonner';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Textarea from '#lib/components/ui/Textarea.svelte';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import ImagePlusIcon from '~icons/mingcute/image-plus-line';
	import SparklesIcon from '~icons/mingcute/sparkles-line';
	import MediaPicker from './MediaPicker.svelte';
	import { translateToPtBr } from './translate.ts';

	interface Props {
		value: Localized<string>;
		label: string;
		/** Doc path (`title`, `metrics.0.label`), used for element ids. */
		path: string;
		multiline?: boolean;
		/** Markdown body: monospace, image insertion, Markdown-aware translation. */
		markdown?: boolean;
	}

	let { value = $bindable(), label, path, multiline = false, markdown = false }: Props = $props();

	const LOCALES = [
		{ locale: 'en', short: 'EN' },
		{ locale: 'pt-BR', short: 'pt-BR' }
	] as const;

	let translating = $state(false);
	let insertInto = $state<keyof Localized<string> | null>(null);
	let pickerOpen = $state(false);

	/**
	 * Writes into the value object the request started from, and only if neither locale changed
	 * while it was pending: a stale translation never replaces newer text.
	 */
	async function translate() {
		const target = value;
		const { en, 'pt-BR': ptBr } = target;
		translating = true;
		try {
			const text = await translateToPtBr(en, markdown ? 'markdown' : 'plain');
			if (text === null) return;
			if (target.en !== en || target['pt-BR'] !== ptBr) {
				toast.warning(`${label}: the translation was discarded`, {
					description: 'The text changed while it was being translated. Translate again.'
				});
				return;
			}
			target['pt-BR'] = text;
		} finally {
			translating = false;
		}
	}

	function openPicker(locale: keyof Localized<string>) {
		insertInto = locale;
		pickerOpen = true;
	}

	/** Appends `![](…)` pointing at the 1280 px WebP, as the public renderer expects. */
	async function insertImage(assetId: string) {
		const locale = insertInto;
		if (locale === null) return;
		const target = value;
		let src: string | undefined;
		try {
			src = (await resolveMedia({ ids: [assetId] }))[assetId]?.fallback;
		} catch {
			toast.error('The image could not be inserted: its address could not be loaded');
			return;
		}
		if (!src) {
			toast.error('The image could not be inserted: it is no longer in the media library');
			return;
		}
		const current = target[locale].trimEnd();
		target[locale] = `${current}${current === '' ? '' : '\n\n'}![Describe the image](${src})\n`;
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
					<div class="flex gap-1">
						{#if markdown}
							<Button
								variant="ghost"
								size="sm"
								aria-label={`Insert image into ${label} (${short})`}
								onclick={() => openPicker(locale)}
								><ImagePlusIcon aria-hidden="true" /><span>Insert image</span></Button
							>
						{/if}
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
				</div>
				{#if multiline || markdown}
					<Textarea
						{id}
						bind:value={value[locale]}
						aria-label={`${label} (${short})`}
						lang={locale}
						rows={markdown ? 14 : 4}
						class={markdown ? 'font-mono text-sm' : ''}
					/>
				{:else}
					<Input {id} bind:value={value[locale]} aria-label={`${label} (${short})`} lang={locale} />
				{/if}
			</div>
		{/each}
	</div>
</fieldset>

{#if markdown}
	<MediaPicker bind:open={pickerOpen} title="Insert an image" onpick={insertImage} />
{/if}
