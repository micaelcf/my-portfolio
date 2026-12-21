<script lang="ts">
	import { untrack } from 'svelte';
	import type { ExperienceDoc } from '#lib/content/docs.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import type { EditorEntry } from '#lib/remote/admin-content.remote.ts';
	import EntryEditor from '../EntryEditor.svelte';
	import LocalizedField from '../LocalizedField.svelte';
	import MediaField from '../MediaField.svelte';
	import MetaFields from '../MetaFields.svelte';
	import OptionalLocalizedField from '../OptionalLocalizedField.svelte';
	import PreviewPane from '../PreviewPane.svelte';
	import TextField from '../TextField.svelte';

	interface Props {
		entry: EditorEntry<'profile'>;
		/** What the home page maps next to the profile: published experiences, résumé locales, count. */
		home: { experiences: ExperienceDoc[]; resumeLocales: Locale[]; publishedProjectCount: number };
	}

	let { entry, home }: Props = $props();

	let doc = $state(untrack(() => structuredClone(entry.draft)));

	async function loadPreview() {
		const [viewModels, hero] = await Promise.all([
			import('#lib/content/view-models.ts'),
			import('#lib/components/public/Hero.svelte')
		]);
		return { toHomeVM: viewModels.toHomeVM, Hero: hero.default };
	}

	/** IANA zones known to this runtime; the server refuses anything `Intl` cannot resolve. */
	const TIME_ZONES = Intl.supportedValuesOf('timeZone');

	const section = 'grid gap-4 rounded-lg border border-border bg-surface p-5';
	const heading = 'text-base font-semibold text-fg';
</script>

<EntryEditor id={entry.id} kind="profile" bind:doc published={entry.published} title="Profile">
	<section class={section} aria-labelledby="profile-identity">
		<h2 id="profile-identity" class={heading}>Identity</h2>
		<TextField
			id="field-name"
			label="Name"
			bind:value={() => doc.name, (next) => (doc.name = next ?? '')}
		/>
		<LocalizedField bind:value={doc.headline} label="Headline" path="headline" />
		<LocalizedField bind:value={doc.bio} label="Bio" path="bio" multiline />
		<LocalizedField bind:value={doc.location} label="Location" path="location" />
		<OptionalLocalizedField
			bind:value={doc.availability}
			label="Availability"
			path="availability"
		/>
		<div class="grid content-start gap-1.5 sm:max-w-md">
			<label for="field-timezone" class="text-sm font-medium text-fg">Time zone</label>
			<input
				id="field-timezone"
				list="time-zones"
				autocomplete="off"
				spellcheck="false"
				class="h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-fg"
				bind:value={doc.timezone}
				aria-describedby="field-timezone-hint"
			/>
			<datalist id="time-zones">
				{#each TIME_ZONES as zone (zone)}
					<option value={zone}></option>
				{/each}
			</datalist>
			<p id="field-timezone-hint" class="text-xs text-muted">
				An IANA time zone such as America/Sao_Paulo; drives the local time on the home page.
			</p>
		</div>
	</section>

	<section class={section} aria-labelledby="profile-portrait">
		<h2 id="profile-portrait" class={heading}>Portrait</h2>
		<p class="text-sm text-muted">
			A square-ish photo: it becomes the goo portrait and the docked avatar.
		</p>
		<MediaField bind:value={doc.avatar} label="Avatar" path="avatar" />
	</section>

	<section class={section} aria-labelledby="profile-contact">
		<h2 id="profile-contact" class={heading}>Contact</h2>
		<TextField
			id="field-email"
			label="Email"
			type="email"
			bind:value={() => doc.email, (next) => (doc.email = next ?? '')}
		/>
		<div class="grid gap-4 sm:grid-cols-2">
			<TextField
				id="field-linkedin"
				label="LinkedIn URL"
				type="url"
				placeholder="https://"
				bind:value={() => doc.linkedinUrl, (next) => (doc.linkedinUrl = next ?? '')}
			/>
			<TextField
				id="field-github"
				label="GitHub URL"
				type="url"
				placeholder="https://"
				bind:value={() => doc.githubUrl, (next) => (doc.githubUrl = next ?? '')}
			/>
		</div>
	</section>

	<MetaFields
		bind:title={() => doc.metaTitle ?? null, (next) => (doc.metaTitle = next)}
		bind:description={() => doc.metaDescription ?? null, (next) => (doc.metaDescription = next)}
		fallback="the name with the current role, and the headline"
	/>

	{#snippet preview()}
		<PreviewPane
			{doc}
			load={loadPreview}
			refs={(draft) => [draft.avatar]}
			map={(m, draft, locale, media) =>
				m.toHomeVM(
					{
						profile: draft,
						experiences: home.experiences,
						featured: [],
						skills: [],
						testimonials: [],
						resumeLocales: home.resumeLocales,
						publishedProjectCount: home.publishedProjectCount
					},
					locale,
					media
				)}
		>
			{#snippet view(m, vm, locale)}
				<m.Hero {vm} {locale} />
			{/snippet}
		</PreviewPane>
	{/snippet}
</EntryEditor>
