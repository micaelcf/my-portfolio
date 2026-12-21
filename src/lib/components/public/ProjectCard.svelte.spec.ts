import { describe, expect, it, vi } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import { render } from 'vitest-browser-svelte';
import { loadLocale } from 'wuchale/load-utils';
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
		// Its accessible name says which project it belongs to.
		await expect.element(page.getByRole('link', { name: 'Source code of Crash Game' })).toBe(repo);
	});

	it('a click on a stack chip opens the case study, a modifier click opens it in a new tab', async () => {
		const { container } = await render(ProjectCard, { props: { vm: card(), locale: 'en' } });
		const caseStudy = container.querySelector<HTMLAnchorElement>('[data-card-link]')!;
		const chip = container.querySelector<HTMLElement>('.chip')!;
		const opened: string[] = [];
		caseStudy.addEventListener('click', (event) => {
			event.preventDefault();
			opened.push('same tab');
		});
		const open = vi.spyOn(window, 'open').mockReturnValue(null);

		// The chip keeps its own hover, so it is above the link: the click reaches the chip.
		expect(hitAt(chip)).toBe(chip);
		chip.click();
		chip.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));

		expect(opened).toEqual(['same tab']);
		expect(open).toHaveBeenCalledExactlyOnceWith(caseStudy.href, '_blank', 'noopener');
		open.mockRestore();
	});

	it('in pt-BR the repo link is named in Portuguese', async () => {
		await loadLocale('pt-BR');
		try {
			await render(ProjectCard, { props: { vm: card(), locale: 'pt-BR' } });

			await expect
				.element(page.getByRole('link', { name: 'Código-fonte de Crash Game' }))
				.toBeInTheDocument();
		} finally {
			await loadLocale('en');
		}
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
