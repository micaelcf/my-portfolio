import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { ProjectCardVM } from '#lib/content/view-models.ts';
import ProjectCard from './ProjectCard.svelte';
// The stretched link is Tailwind classes: without the site stylesheet nothing covers the card.
import '../../../routes/layout.css';

const card = (overrides: Partial<ProjectCardVM> = {}): ProjectCardVM => ({
	slug: 'crash-game',
	title: 'Crash Game',
	pitch: 'A multiplayer crash game with verifiable rounds.',
	role: 'Solo project',
	period: { start: { iso: '2026-05', label: 'May 2026' }, end: null },
	stack: ['Bun', 'Postgres'],
	confidential: false,
	company: null,
	cover: null,
	links: { live: null, repo: 'https://github.com/micaelcf/crash-game-cassino' },
	...overrides
});

/** The element a click at the centre of `el` lands on. */
function hitAt(el: Element): Element | null {
	const box = el.getBoundingClientRect();
	return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
}

describe('ProjectCard', () => {
	it('a click on the card body opens the case study, and the repo link opens the repo', async () => {
		const { container } = await render(ProjectCard, { props: { vm: card(), locale: 'en' } });
		const article = container.querySelector('[data-project-card]')!;
		const caseStudy = container.querySelector<HTMLAnchorElement>('[data-card-link]')!;
		const repo = container.querySelector<HTMLAnchorElement>('[data-repo-link]')!;

		expect(caseStudy.getAttribute('href')).toBe('/projects/crash-game');
		expect(repo.href).toBe('https://github.com/micaelcf/crash-game-cassino');
		// Two separate links: the repo link is not nested inside the case-study one.
		expect(caseStudy.contains(repo)).toBe(false);

		// The pitch sits under the stretched title link: clicking it reaches the case-study link.
		expect(hitAt(container.querySelector('p')!)?.closest('a')).toBe(caseStudy);
		expect(hitAt(article)?.closest('a')).toBe(caseStudy);
		// The repo link is raised above that layer.
		expect(hitAt(repo)?.closest('a')).toBe(repo);
	});

	it('a card without a repo, or a confidential one, shows no repo link', async () => {
		const { container } = await render(ProjectCard, {
			props: {
				vm: card({ confidential: true, links: { live: null, repo: null } }),
				locale: 'en'
			}
		});

		expect(container.querySelector('[data-repo-link]')).toBeNull();
		expect(container.querySelector('[data-card-link]')).not.toBeNull();
	});
});
