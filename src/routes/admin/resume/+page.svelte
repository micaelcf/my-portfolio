<script lang="ts">
	import { resolve } from '$app/paths';
	import { toast } from 'svelte-sonner';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { getResumes, setResume } from '#lib/remote/admin-media.remote.ts';
	import { uploadMedia } from '#lib/admin/upload.ts';
	import ArrowRightUpIcon from '~icons/mingcute/arrow-right-up-line';
	import PdfIcon from '~icons/mingcute/pdf-line';
	import UploadIcon from '~icons/mingcute/upload-2-line';

	const resumes = getResumes();

	const SLOTS: { locale: Locale; label: string; alias: string }[] = [
		{ locale: 'en', label: 'English', alias: resolve('/[[lang=lang]]/resume.pdf', {}) },
		{
			locale: 'pt-BR',
			label: 'Portuguese (pt-BR)',
			alias: resolve('/[[lang=lang]]/resume.pdf', { lang: 'pt' })
		}
	];

	let busy = $state<Locale | null>(null);
	/** Last refusal per locale, shown next to its picker. */
	let errors = $state<Partial<Record<Locale, string>>>({});

	async function upload(locale: Locale, event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		errors[locale] = undefined;
		if (file.type !== 'application/pdf') {
			const message = `“${file.name}” is not a PDF.`;
			errors[locale] = message;
			toast.error(message);
			return;
		}
		busy = locale;
		try {
			const result = await uploadMedia(file);
			if (!result.ok) {
				errors[locale] = result.message;
				toast.error(result.message);
				return;
			}
			const { failed } = await setResume({ locale, assetId: result.assetId });
			await resumes.refresh();
			toast.success(`Résumé (${locale}) updated`);
			if (failed.length > 0) {
				toast.warning(`Some pages were not refreshed: ${failed.join(', ')}`);
			}
		} catch {
			toast.error(`Uploading the ${locale} résumé failed`);
		} finally {
			busy = null;
		}
	}

	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head>
	<title>Résumé · Backoffice</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<header>
		<h1 class="text-2xl font-semibold text-fg">Résumé</h1>
		<p class="text-sm text-muted">
			One PDF per language. Visitors download it from the stable links below, which always point at
			the latest upload.
		</p>
	</header>

	<div class="grid gap-4 md:grid-cols-2">
		{#each SLOTS as slot (slot.locale)}
			{@const current = (await resumes)[slot.locale]}
			<section
				class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
				aria-labelledby="resume-{slot.locale}"
				data-locale={slot.locale}
			>
				<h2 id="resume-{slot.locale}" class="text-lg font-semibold text-fg">{slot.label}</h2>
				{#if current}
					<p class="flex items-center gap-1.5 text-sm text-fg">
						<PdfIcon aria-hidden="true" class="shrink-0 text-muted" />
						<a
							class="inline-flex min-w-0 items-center gap-1 underline underline-offset-2"
							href={resolve('/media/[file]', { file: `${current.hash}.pdf` })}
							target="_blank"
							rel="noopener"
							><span class="truncate">{current.originalName}</span><ArrowRightUpIcon
								aria-hidden="true"
								class="shrink-0 opacity-60"
							/></a
						>
					</p>
					<p class="text-xs text-muted">
						Uploaded {dateFormat.format(new Date(current.uploadedAt))} · public link
						<a class="font-mono underline underline-offset-2" href={slot.alias}>{slot.alias}</a>
					</p>
					{#if current.stale}
						<p
							role="status"
							class="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm text-fg"
						>
							Content was published after this PDF was uploaded. Export a new PDF and upload it.
						</p>
					{/if}
				{:else}
					<p class="text-sm text-muted">No PDF uploaded yet.</p>
				{/if}
				{#if errors[slot.locale]}
					<p role="alert" class="text-sm text-red-500">{errors[slot.locale]}</p>
				{/if}
				<label
					class={[
						buttonClasses('secondary', 'sm'),
						'cursor-pointer self-start focus-within:outline-2'
					]}
				>
					<UploadIcon aria-hidden="true" />
					<span>{busy === slot.locale ? 'Uploading…' : current ? 'Replace PDF' : 'Upload PDF'}</span
					>
					<input
						type="file"
						class="sr-only"
						accept="application/pdf"
						aria-label={`Upload ${slot.label} résumé PDF`}
						disabled={busy !== null}
						onchange={(event) => upload(slot.locale, event)}
					/>
				</label>
			</section>
		{/each}
	</div>
</div>
