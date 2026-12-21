import { page, userEvent } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import type { ImageVM, ProjectPageVM } from '#lib/content/view-models.ts';
import { PORTRAIT_SRC } from '#lib/motion/testing.ts';
import ProjectPage from './ProjectPage.svelte';

const picture = (alt: string): ImageVM => ({
	srcset: { avif: '', webp: `${PORTRAIT_SRC} 200w` },
	fallback: PORTRAIT_SRC,
	width: 1600,
	height: 1000,
	alt
});

const vm: ProjectPageVM = {
	slug: 'acme',
	title: 'Acme portal',
	pitch: 'Pitch.',
	role: 'Lead',
	period: { start: { iso: '2024-01', label: 'Jan 2024' }, end: null },
	stack: [],
	confidential: false,
	company: null,
	cover: picture('Cover diagram'),
	links: { live: null, repo: null },
	metrics: [],
	// What renderMarkdown makes of `![Body diagram](…)`; an image inside a link stays a link.
	bodyHtml:
		`<p><button type="button" data-zoom aria-haspopup="dialog"><img src="${PORTRAIT_SRC}" alt="Body diagram" width="800" height="500"></button></p>` +
		`<p><a href="https://example.com"><img src="${PORTRAIT_SRC}" alt="Linked badge"></a></p>`,
	gallery: [picture('Gallery shot')],
	metaTitle: null,
	metaDescription: null,
	updatedAt: null
};

describe('ProjectPage image viewer', () => {
	it('opens any case-study image and pages through all of them in page order', async () => {
		await render(ProjectPage, { vm });

		await page.getByRole('button', { name: 'Body diagram' }).click();
		const dialog = page.getByRole('dialog', { name: 'Body diagram' });
		await expect.element(dialog).toBeVisible();
		await expect.element(page.getByText('2 / 3')).toBeVisible();

		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('dialog')).toHaveAccessibleName('Gallery shot');
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(page.getByRole('dialog')).toHaveAccessibleName('Cover diagram');
	});

	it('opens a plain body image clicked before it loaded, once it has', async () => {
		await render(ProjectPage, {
			vm: {
				...vm,
				// An unresolved body image (not in the media index): no size until it loads.
				bodyHtml: `<p><button type="button" data-zoom aria-haspopup="dialog"><img alt="Late diagram"></button></p>`
			}
		});
		await page.getByRole('button', { name: 'Late diagram' }).click();
		const img = document.querySelector<HTMLImageElement>('.prose img');
		if (!img) throw new Error('no body image');
		img.src = PORTRAIT_SRC;
		await expect.element(page.getByRole('dialog', { name: 'Late diagram' })).toBeVisible();
	});

	it('a later click wins over an earlier one still waiting for its image', async () => {
		await render(ProjectPage, {
			vm: {
				...vm,
				bodyHtml: `<p><button type="button" data-zoom aria-haspopup="dialog"><img alt="Late diagram"></button></p>`
			}
		});
		await page.getByRole('button', { name: 'Late diagram' }).click();
		await page.getByRole('button', { name: 'Cover diagram' }).click();
		await expect.element(page.getByRole('dialog', { name: 'Cover diagram' })).toBeVisible();

		const img = document.querySelector<HTMLImageElement>('.prose img');
		if (!img) throw new Error('no body image');
		const loaded = new Promise((resolve) => img.addEventListener('load', resolve, { once: true }));
		img.src = PORTRAIT_SRC;
		await loaded;
		await new Promise((resolve) => setTimeout(resolve, 100));
		await expect.element(page.getByRole('dialog')).toHaveAccessibleName('Cover diagram');
	});

	it('opens from the keyboard and, closed, returns focus to the image it showed last', async () => {
		await render(ProjectPage, { vm });
		const cover = page.getByRole('button', { name: 'Cover diagram' });

		cover.element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByRole('dialog', { name: 'Cover diagram' })).toBeVisible();
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(page.getByRole('dialog')).toHaveAccessibleName('Gallery shot');
		await userEvent.keyboard('{Escape}');

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Gallery shot' })).toHaveFocus();
	});
});
