<!--
	A Markdown body in both locales: one locale at a time with room to write, or side by side to
	review a translation. The toolbar writes Markdown at the cursor of the locale last focused:
	headings, emphasis, links, code, callouts, images and the case-study visuals
	(docs/voice/visuals.md). "Translate to pt-BR" fills the pt-BR draft from the EN text; it never
	saves.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import type { Localized } from '#lib/content/docs.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import { fieldClasses } from '#lib/components/ui/variants.ts';
	import { resolveMedia } from '#lib/remote/admin-content.remote.ts';
	import BoldIcon from '~icons/mingcute/bold-line';
	import ChartIcon from '~icons/mingcute/chart-bar-line';
	import CodeIcon from '~icons/mingcute/code-line';
	import ColumnsIcon from '~icons/mingcute/columns-2-line';
	import Heading2Icon from '~icons/mingcute/heading-2-line';
	import Heading3Icon from '~icons/mingcute/heading-3-line';
	import ImagePlusIcon from '~icons/mingcute/image-plus-line';
	import LinkIcon from '~icons/mingcute/link-line';
	import QuoteIcon from '~icons/mingcute/blockquote-line';
	import SparklesIcon from '~icons/mingcute/sparkles-line';
	import MediaPicker from './MediaPicker.svelte';
	import { translateField } from './translate-field.ts';
	import { VISUAL_TEMPLATES } from './visual-templates.ts';

	interface Props {
		value: Localized<string>;
		label: string;
		/** Doc path (`body`), used for element ids. */
		path: string;
	}

	let { value = $bindable(), label, path }: Props = $props();

	type Locale = keyof Localized<string>;
	const LOCALES = [
		{ locale: 'en', short: 'EN' },
		{ locale: 'pt-BR', short: 'pt-BR' }
	] as const;
	const SHORT: Record<Locale, string> = { en: 'EN', 'pt-BR': 'pt-BR' };

	/** The locale the toolbar writes into: the tab shown, or the textarea focused last. */
	let active = $state<Locale>('en');
	let sideBySide = $state(false);
	let translating = $state(false);
	let pickerOpen = $state(false);
	let visualsOpen = $state(false);
	/** Where the toolbar inserts: the textarea's selection once it was focused, else the end. */
	const areas: Partial<Record<Locale, HTMLTextAreaElement>> = {};
	const focused: Partial<Record<Locale, boolean>> = {};

	const words = $derived(value[active].split(/\s+/).filter(Boolean).length);

	function selection(locale: Locale): [number, number] {
		const area = areas[locale];
		const end = value[locale].length;
		return focused[locale] && area ? [area.selectionStart, area.selectionEnd] : [end, end];
	}

	async function select(locale: Locale, start: number, end: number) {
		await tick();
		areas[locale]?.focus();
		areas[locale]?.setSelectionRange(start, end);
	}

	/** Wraps the selection (or `placeholder`) in `before`/`after` and selects the inner text. */
	function wrap(before: string, after: string, placeholder: string) {
		const locale = active;
		const text = value[locale];
		const [start, end] = selection(locale);
		const inner = text.slice(start, end) || placeholder;
		value[locale] = text.slice(0, start) + before + inner + after + text.slice(end);
		void select(locale, start + before.length, start + before.length + inner.length);
	}

	/** Starts the line the cursor is on with `prefix` (a heading marker). */
	function prefixLine(prefix: string) {
		const locale = active;
		const text = value[locale];
		const [start] = selection(locale);
		const lineStart = text.lastIndexOf('\n', start - 1) + 1;
		const line = text.slice(lineStart).replace(/^#{1,6}\s+/, '');
		value[locale] = text.slice(0, lineStart) + prefix + line;
		const cursor = lineStart + prefix.length + (start - lineStart);
		void select(locale, cursor, cursor);
	}

	/** Puts `block` on its own paragraph at the cursor of `locale`. */
	function insertBlock(block: string, locale: Locale = active) {
		const text = value[locale];
		const [, at] = selection(locale);
		const head = text.slice(0, at).trimEnd();
		const tail = text.slice(at).trimStart();
		const lead = head === '' ? '' : `${head}\n\n`;
		value[locale] = `${lead}${block}\n${tail === '' ? '' : `\n${tail}`}`;
		const cursor = lead.length + block.length;
		void select(locale, cursor, cursor);
	}

	function shortcut(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
		const key = event.key.toLowerCase();
		if (key === 'b') wrap('**', '**', 'bold');
		else if (key === 'i') wrap('_', '_', 'italic');
		else if (key === 'k') wrap('[', '](https://)', 'link text');
		else return;
		event.preventDefault();
	}

	async function translate() {
		translating = true;
		try {
			if ((await translateField(value, 'markdown', label)) && !sideBySide) active = 'pt-BR';
		} finally {
			translating = false;
		}
	}

	let insertInto: Locale = 'en';

	function openPicker() {
		insertInto = active;
		pickerOpen = true;
	}

	/** Inserts `![](…)` pointing at the 1280 px WebP, as the public renderer expects. */
	async function insertImage(assetId: string) {
		const locale = insertInto;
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
		insertBlock(`![Describe the image](${src})`, locale);
	}

	function insertVisual(text: string) {
		visualsOpen = false;
		insertBlock(text);
	}

	const tool = 'size-8 px-0';
</script>

<fieldset class="grid gap-2" data-path={path}>
	<legend class="mb-1 text-sm font-medium text-fg">{label}</legend>

	<div class="flex flex-wrap items-center justify-between gap-2">
		{#if sideBySide}
			<p class="text-sm text-muted">EN and pt-BR side by side</p>
		{:else}
			<div
				role="tablist"
				aria-label={`${label} language`}
				class="inline-flex rounded-lg border border-border p-0.5"
			>
				{#each LOCALES as { locale, short } (locale)}
					<button
						type="button"
						role="tab"
						id={`tab-${path}-${locale}`}
						aria-selected={active === locale}
						aria-controls={`panel-${path}-${locale}`}
						class={[
							'h-7 rounded-md px-3 font-mono text-xs transition-colors',
							active === locale ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
						]}
						onclick={() => (active = locale)}
						>{short}{#if value[locale].trim() === ''}<span class="text-faint">
								· empty</span
							>{/if}</button
					>
				{/each}
			</div>
		{/if}
		<div class="flex flex-wrap gap-1">
			<Button
				variant="ghost"
				size="sm"
				aria-pressed={sideBySide}
				onclick={() => (sideBySide = !sideBySide)}
				><ColumnsIcon aria-hidden="true" /><span
					>{sideBySide ? 'One language' : 'Side by side'}</span
				></Button
			>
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
		</div>
	</div>

	<div
		role="toolbar"
		aria-label={`Format ${label} (${SHORT[active]})`}
		class="relative flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1"
	>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Heading"
			onclick={() => prefixLine('## ')}><Heading2Icon aria-hidden="true" /></Button
		>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Subheading"
			onclick={() => prefixLine('### ')}><Heading3Icon aria-hidden="true" /></Button
		>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Bold (Ctrl+B)"
			onclick={() => wrap('**', '**', 'bold')}><BoldIcon aria-hidden="true" /></Button
		>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Link (Ctrl+K)"
			onclick={() => wrap('[', '](https://)', 'link text')}><LinkIcon aria-hidden="true" /></Button
		>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Code block"
			onclick={() => insertBlock('```ts\n\n```')}><CodeIcon aria-hidden="true" /></Button
		>
		<Button
			variant="ghost"
			size="sm"
			class={tool}
			aria-label="Callout"
			onclick={() => insertBlock('> [!NOTE]\n> ')}><QuoteIcon aria-hidden="true" /></Button
		>
		<span class="mx-1 h-5 w-px bg-border" aria-hidden="true"></span>
		<Button
			variant="ghost"
			size="sm"
			aria-label={`Insert image into ${label} (${SHORT[active]})`}
			onclick={openPicker}><ImagePlusIcon aria-hidden="true" /><span>Image</span></Button
		>
		<Button
			variant="ghost"
			size="sm"
			aria-expanded={visualsOpen}
			aria-controls={`visuals-${path}`}
			onclick={() => (visualsOpen = !visualsOpen)}
			><ChartIcon aria-hidden="true" /><span>Visual</span></Button
		>
		{#if visualsOpen}
			<ul
				id={`visuals-${path}`}
				class="absolute top-full left-0 z-20 mt-1 grid min-w-48 gap-0.5 rounded-lg border border-border bg-surface p-1 shadow-lg"
				aria-label="Insert a visual"
			>
				{#each VISUAL_TEMPLATES as template (template.id)}
					<li>
						<button
							type="button"
							class="w-full rounded-md px-3 py-1.5 text-left text-sm text-fg hover:bg-surface-2"
							onclick={() => insertVisual(template.text)}>{template.label}</button
						>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class={['grid gap-3', sideBySide && 'md:grid-cols-2']}>
		{#each LOCALES as { locale, short } (locale)}
			{@const id = `field-${path}-${locale}`}
			<div
				id={`panel-${path}-${locale}`}
				class="grid content-start gap-1.5"
				data-locale={locale}
				role={sideBySide ? undefined : 'tabpanel'}
				aria-labelledby={sideBySide ? undefined : `tab-${path}-${locale}`}
				hidden={!sideBySide && active !== locale}
			>
				{#if sideBySide}
					<label for={id} class="font-mono text-xs text-muted">{short}</label>
				{/if}
				<textarea
					{id}
					{@attach (area) => {
						areas[locale] = area;
						return () => delete areas[locale];
					}}
					bind:value={value[locale]}
					aria-label={`${label} (${short})`}
					lang={locale}
					rows={24}
					class={[
						fieldClasses,
						'field-sizing-content max-h-[75vh] min-h-[28rem] resize-y font-mono text-sm leading-relaxed'
					]}
					onfocus={() => {
						focused[locale] = true;
						active = locale;
					}}
					onkeydown={shortcut}></textarea>
			</div>
		{/each}
	</div>

	<p class="text-xs text-muted">
		{SHORT[active]} · {words} words, about {Math.max(1, Math.round(words / 220))} min to read. Visuals
		are <code>```diagram</code> and <code>```chart</code> blocks: see docs/voice/visuals.md.
	</p>
</fieldset>

<MediaPicker bind:open={pickerOpen} title="Insert an image" onpick={insertImage} />
