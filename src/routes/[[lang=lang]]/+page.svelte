<!--
	Home (P1/P2): living-blob portrait hero → split view. The portrait docks into the left column (top bar
	on narrow screens) as the hero scrolls away; the index follows the section in view.
-->
<script lang="ts">
	import ContactForm from '#lib/components/public/ContactForm.svelte';
	import ContactLinks from '#lib/components/public/ContactLinks.svelte';
	import ExperienceList from '#lib/components/public/ExperienceList.svelte';
	import Hero from '#lib/components/public/Hero.svelte';
	import HomeAside, { type SectionId } from '#lib/components/public/HomeAside.svelte';
	import ProjectCard from '#lib/components/public/ProjectCard.svelte';
	import Seo from '#lib/components/public/Seo.svelte';
	import Testimonials from '#lib/components/public/Testimonials.svelte';
	import Chip from '#lib/components/ui/Chip.svelte';
	import { whenIdle } from '#lib/components/public/idle.ts';
	import { pageHref, pagePath } from '#lib/components/public/links.ts';
	import { homeJsonLd } from '#lib/components/public/seo.ts';
	import type { DockState } from '#lib/components/public/dock.ts';
	import { reducedMotionQuery } from '#lib/motion/preferences.ts';
	import ArrowRightIcon from '~icons/mingcute/arrow-right-line';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const vm = $derived(data.vm);
	const profile = $derived(vm.profile);

	const sections = $derived<{ id: SectionId; label: string }[]>([
		{ id: 'work', label: 'Work' },
		{ id: 'experience', label: 'Experience' },
		{ id: 'toolkit', label: 'Toolkit' },
		...(vm.testimonials.length > 0
			? [{ id: 'testimonials' as const, label: 'What people say' }]
			: []),
		{ id: 'about', label: 'About' },
		{ id: 'contact', label: 'Contact' }
	]);

	let active = $state<SectionId | null>(null);
	let dock = $state<DockState>({ settled: false, flying: false });

	// Scrollspy: the section crossing a line at 35% of the viewport is current. Sections tile the
	// right column (padding, no margins), so at most one crosses it. An IntersectionObserver keeps
	// the set of on-screen sections; a passive, rAF-throttled scroll pass measures only those.
	$effect(() => {
		const visible: Record<string, boolean> = {};
		let frame = 0;
		const pick = () => {
			frame = 0;
			const line = window.innerHeight * 0.35;
			let found: SectionId | null = null;
			for (const section of sections) {
				const el = document.getElementById(section.id);
				if (!el || !visible[section.id]) continue;
				const r = el.getBoundingClientRect();
				if (r.top <= line && r.bottom > line) found = section.id;
			}
			active = found;
		};
		const request = () => {
			if (!frame) frame = requestAnimationFrame(pick);
		};
		const observer = new IntersectionObserver((entries) => {
			for (const entry of entries) visible[entry.target.id] = entry.isIntersecting;
			request();
		});
		for (const section of sections) {
			const el = document.getElementById(section.id);
			if (el) observer.observe(el);
		}
		window.addEventListener('scroll', request, { passive: true });
		window.addEventListener('resize', request, { passive: true });
		return () => {
			observer.disconnect();
			window.removeEventListener('scroll', request);
			window.removeEventListener('resize', request);
			if (frame) cancelAnimationFrame(frame);
		};
	});

	// Portrait + name dock controller: its own chunk, after idle; none under reduced motion (the
	// portrait stays in the hero, the left column keeps its static avatar and name).
	$effect(() => {
		if (reducedMotionQuery.current) return;
		const hero = document.querySelector<HTMLElement>('[data-hero]');
		const heroSlot = document.querySelector<HTMLElement>('[data-hero-slot]');
		const dockSlot = document.querySelector<HTMLElement>('[data-dock-slot]');
		const portrait = document.querySelector<HTMLElement>('[data-dock-portrait]');
		const heroName = document.querySelector<HTMLElement>('[data-hero-name]');
		const asideName = document.querySelector<HTMLElement>('[data-aside-name]');
		if (!hero || !heroSlot || !dockSlot || !portrait || !heroName || !asideName) return;
		let stop: (() => void) | undefined;
		let cancelled = false;
		const cancelIdle = whenIdle(() => {
			void import('#lib/components/public/dock.ts').then(({ startDock }) => {
				if (cancelled) return;
				stop = startDock(
					{ hero, heroSlot, dockSlot, portrait, heroName, asideName },
					(state) => (dock = state)
				);
			});
		});
		return () => {
			cancelled = true;
			cancelIdle();
			stop?.();
			dock = { settled: false, flying: false };
		};
	});

	const title = $derived(
		profile.metaTitle ?? `${profile.name} · ${vm.now?.role ?? profile.headline}`
	);
	const jsonLd = $derived(
		homeJsonLd(vm, {
			url: new URL(pagePath({ route: 'home' }, data.locale), data.origin).href,
			name: title,
			locale: data.locale,
			origin: data.origin,
			image: data.ogImage
		})
	);
</script>

<Seo
	origin={data.origin}
	locale={data.locale}
	page={{ route: 'home' }}
	{title}
	description={profile.metaDescription ?? profile.headline}
	image={data.ogImage}
	type="profile"
	{jsonLd}
/>

<Hero {vm} locale={data.locale} settled={dock.settled} springPaused={dock.flying} />

<div
	class="split mx-auto w-full max-w-310 lg:grid lg:grid-cols-[minmax(18rem,0.8fr)_1.2fr] lg:gap-18 lg:px-8"
>
	<HomeAside {profile} resumeLocales={vm.resumeLocales} locale={data.locale} {sections} {active} />

	<div
		data-home-right
		class="right px-5 pt-10 pb-24 sm:px-8 lg:px-0 lg:pt-14 [&>section]:scroll-mt-24 [&>section]:pb-24 lg:[&>section]:scroll-mt-10"
	>
		<section id="work" aria-labelledby="work-title">
			<h2 id="work-title" class="eyebrow">Work</h2>
			<div class="grid gap-4">
				{#each vm.featuredProjects as project (project.slug)}
					<ProjectCard vm={project} locale={data.locale} />
				{/each}
			</div>
			<a
				href={pageHref({ route: 'projects' }, data.locale)}
				class="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline"
				><span>All projects</span><ArrowRightIcon aria-hidden="true" /></a
			>
		</section>

		<section id="experience" aria-labelledby="experience-title">
			<h2 id="experience-title" class="eyebrow">Experience</h2>
			<ExperienceList experiences={vm.experiences} locale={data.locale} />
			<a
				href={pageHref({ route: 'resume' }, data.locale)}
				class="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline"
				><span>Full résumé</span><ArrowRightIcon aria-hidden="true" /></a
			>
		</section>

		<section id="toolkit" aria-labelledby="toolkit-title">
			<h2 id="toolkit-title" class="eyebrow">Toolkit</h2>
			<div class="grid gap-6 sm:grid-cols-2">
				{#each vm.skills as group, i (i)}
					<div class="grid content-start gap-2">
						<h3 class="text-sm text-muted">{group.name}</h3>
						<div class="flex flex-wrap gap-1.5">
							<!-- Index keys: a skill saved twice must not crash the page. -->
							{#each group.skills as skill, j (j)}
								<Chip>{skill}</Chip>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</section>

		{#if vm.testimonials.length > 0}
			<section id="testimonials" aria-labelledby="testimonials-title">
				<h2 id="testimonials-title" class="eyebrow">What people say</h2>
				<Testimonials items={vm.testimonials} />
			</section>
		{/if}

		<section id="about" aria-labelledby="about-title">
			<h2 id="about-title" class="eyebrow">About</h2>
			<div class="grid max-w-2xl gap-4 text-lg leading-relaxed text-pretty text-fg sm:text-xl">
				{#each profile.bio as paragraph, i (i)}
					<p>{paragraph}</p>
				{/each}
			</div>
		</section>

		<section id="contact" aria-labelledby="contact-title">
			<h2 id="contact-title" class="eyebrow">Contact</h2>
			<p class="mb-6 text-3xl font-semibold tracking-tight text-balance text-fg sm:text-4xl">
				Let's build something.
			</p>
			<ContactLinks
				email={profile.email}
				linkedinUrl={profile.linkedinUrl}
				githubUrl={profile.githubUrl}
			/>
			<div class="mt-10 max-w-xl">
				<ContactForm locale={data.locale} />
			</div>
		</section>
	</div>
</div>

<style>
	.eyebrow {
		margin-bottom: 1.25rem;
		color: var(--faint);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
</style>
