<!--
	Case study route: the article (ProjectPage, shared with the editor preview) plus what only the
	public page has: the byline (author → résumé, last update), related case studies and the next
	step (résumé, contact).
-->
<script lang="ts">
	import ProjectPage from '#lib/components/public/ProjectPage.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import { buttonClasses } from '#lib/components/ui/variants.ts';
	import { pageHref, pagePath, type PublicPage } from '#lib/components/public/links.ts';
	import { caseStudyJsonLd } from '#lib/components/public/seo.ts';
	import { META_TITLE_MAX } from '#lib/content/completeness.ts';
	import ArrowLeftIcon from '~icons/mingcute/arrow-left-line';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import MailIcon from '~icons/mingcute/mail-line';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const vm = $derived(data.vm);
	const page = $derived<PublicPage>({ route: 'project', slug: vm.slug });
	const title = $derived.by(() => {
		if (vm.metaTitle) return vm.metaTitle;
		const named = `${vm.title} · ${data.authorName}`;
		// Search results cut longer titles: the name suffix only goes on when it fits.
		return named.length <= META_TITLE_MAX ? named : vm.title;
	});
	const updated = $derived(
		vm.updatedAt &&
			new Intl.DateTimeFormat(data.locale, {
				month: 'long',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(new Date(vm.updatedAt))
	);
	const jsonLd = $derived.by(() => {
		const url = (p: PublicPage) => new URL(pagePath(p, data.locale), data.origin).href;
		const self = url(page);
		return caseStudyJsonLd(
			vm,
			data.authorName,
			{ url: self, name: title, locale: data.locale, origin: data.origin, image: data.ogImage },
			[
				{ name: 'Home', url: url({ route: 'home' }) },
				{ name: 'Projects', url: url({ route: 'projects' }) },
				{ name: vm.title, url: self }
			]
		);
	});
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	{page}
	{title}
	description={vm.metaDescription ?? vm.pitch}
	image={data.ogImage}
	type="article"
	{jsonLd}
	markdownPath={`${pagePath(page, data.locale)}.md`}
/>

{#snippet byline()}
	<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted" data-byline>
		<span>By</span>
		<a
			href={pageHref({ route: 'resume' }, data.locale)}
			rel="author"
			class="font-medium text-fg underline-offset-4 hover:text-accent hover:underline"
			>{data.authorName}</a
		>
		{#if vm.updatedAt && updated}
			<span aria-hidden="true" class="text-faint">·</span>
			<span>Updated</span>
			<time datetime={vm.updatedAt}>{updated}</time>
		{/if}
	</p>
{/snippet}

<!-- As wide as the case study's images; its text column centres at max-w-3xl, the back link too. -->
<div class="mx-auto w-full max-w-5xl px-5 pt-8 pb-24 sm:px-8 sm:pt-12">
	<div class="mx-auto mb-8 max-w-3xl">
		<a
			href={pageHref({ route: 'projects' }, data.locale)}
			class="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-fg"
			><ArrowLeftIcon aria-hidden="true" /><span>All projects</span></a
		>
	</div>
	<ProjectPage {vm} {byline} />

	<div class="mx-auto mt-20 grid max-w-3xl gap-12 border-t border-border pt-10">
		{#if data.related.length > 0}
			<section aria-labelledby="related-title" data-related>
				<h2
					id="related-title"
					class="mb-5 font-mono text-xs tracking-[0.14em] text-faint uppercase"
				>
					Related case studies
				</h2>
				<ul class="grid gap-3">
					{#each data.related as study (study.slug)}
						<li>
							<a
								href={pageHref({ route: 'project', slug: study.slug }, data.locale)}
								class="group grid gap-1 rounded-xl border border-border p-4 transition-colors duration-150 hover:border-accent sm:p-5"
							>
								<span
									class="inline-flex items-center gap-1.5 font-medium text-fg group-hover:text-accent"
									><span>{study.title}</span><ArrowRightIcon aria-hidden="true" /></span
								>
								<span class="text-sm text-pretty text-muted">{study.pitch}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section aria-labelledby="next-title" class="grid gap-4" data-next-step>
			<h2 id="next-title" class="font-mono text-xs tracking-[0.14em] text-faint uppercase">
				Next step
			</h2>
			<p class="text-pretty text-muted">
				Every role and degree is on the résumé. For a question about this work, write to me.
			</p>
			<div class="flex flex-wrap gap-3">
				<a href={pageHref({ route: 'resume' }, data.locale)} class={buttonClasses('primary', 'md')}
					><span>Read the résumé</span><ArrowRightIcon aria-hidden="true" /></a
				>
				<a
					href={`${pageHref({ route: 'home' }, data.locale)}#contact`}
					class={buttonClasses('secondary', 'md')}
					><MailIcon aria-hidden="true" /><span>Get in touch</span></a
				>
			</div>
		</section>
	</div>
</div>
