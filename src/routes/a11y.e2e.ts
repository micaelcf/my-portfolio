import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import type { AxeResults } from 'axe-core';
import { fixtureDoc } from '../lib/content/__fixtures__/docs.ts';
import { expect, test } from '../e2e/fixtures.ts';

declare global {
	interface Window {
		axe: { run: () => Promise<AxeResults> };
	}
}

// RF-018 (C113, C114). Every signature moment stays enabled: no reduced-motion emulation.
// The e2e seed publishes the fixture project, which gives the case-study route its slug.

const AXE_PATH = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const SLUG = fixtureDoc('project').slug;
const PAGES = [
	'/',
	'/projects',
	`/projects/${SLUG}`,
	'/resume',
	'/pt',
	'/pt/projects',
	`/pt/projects/${SLUG}`,
	'/pt/resume'
];
const THEMES = ['dark', 'light'] as const;

/** Applies the persisted theme before any page script runs, as a returning visitor would. */
async function useTheme(page: Page, theme: (typeof THEMES)[number]) {
	await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
}

/** Load, hydrate, and let the idle-loaded signature chunks mount before inspecting the page. */
async function settle(page: Page, path: string) {
	const response = await page.goto(path, { waitUntil: 'networkidle' });
	expect(response?.status(), `${path} status`).toBe(200);
	await page.evaluate(() => {
		const { promise, resolve } = Promise.withResolvers<void>();
		requestIdleCallback(() => requestIdleCallback(() => resolve()));
		return promise;
	});
}

for (const path of PAGES) {
	for (const theme of THEMES) {
		test(`axe: ${path} has no violations in ${theme} theme @chromium`, async ({ page }) => {
			await useTheme(page, theme);
			await settle(page, path);
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

			await page.addScriptTag({ path: AXE_PATH });
			const results = await page.evaluate(() => window.axe.run());
			const violations = results.violations.map((violation) => ({
				rule: violation.id,
				impact: violation.impact,
				help: violation.help,
				nodes: violation.nodes.map((node) => ({
					target: node.target.join(' '),
					summary: node.failureSummary
				}))
			}));
			expect(violations, `axe violations on ${path} (${theme})`).toEqual([]);
		});
	}
}

type Stop = { id: string; focusVisible: boolean; outline: string; boxShadow: string };

// @chromium: Obscura implements neither sequential focus navigation nor :focus-visible.
test('keyboard: every interactive element on / is reachable by Tab in DOM order with a visible focus ring @chromium', async ({
	page
}) => {
	await settle(page, '/');

	// Tag every element the browser would put in the sequential focus order, in DOM order.
	const expected = await page.evaluate(() => {
		const selector = [
			'a[href]',
			'area[href]',
			'button',
			'input:not([type="hidden"])',
			'select',
			'textarea',
			'summary',
			'iframe',
			'audio[controls]',
			'video[controls]',
			'[contenteditable]:not([contenteditable="false"])',
			'[tabindex]'
		].join(',');
		const candidates = [...document.querySelectorAll<HTMLElement>(selector)].filter(
			(element) =>
				element.tabIndex >= 0 &&
				!element.matches(':disabled') &&
				!element.closest('[inert]') &&
				element.checkVisibility({ visibilityProperty: true })
		);
		return candidates.map((element, index) => {
			const id = `stop-${index}`;
			element.dataset.a11yStop = id;
			const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
			return { id, label: `<${element.tagName.toLowerCase()}> ${name.slice(0, 40)}` };
		});
	});
	expect(expected.length, 'interactive elements on /').toBeGreaterThan(0);

	// Start from the document itself so the first Tab lands on the first focusable element.
	await page.evaluate(() => {
		(document.activeElement as HTMLElement | null)?.blur();
		window.scrollTo(0, 0);
	});

	const stops: Stop[] = [];
	for (let step = 0; step < expected.length; step++) {
		await page.keyboard.press('Tab');
		stops.push(
			await page.evaluate(() => {
				const active = document.activeElement as HTMLElement | null;
				const style = active ? getComputedStyle(active) : null;
				const outlineVisible =
					!!style && style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0;
				return {
					id: active?.dataset.a11yStop ?? `untagged <${active?.tagName.toLowerCase() ?? 'none'}>`,
					focusVisible: !!active?.matches(':focus-visible'),
					outline: outlineVisible ? `${style.outlineStyle} ${style.outlineWidth}` : 'none',
					boxShadow: style?.boxShadow ?? 'none'
				};
			})
		);
	}

	expect(
		stops.map((stop) => stop.id),
		`Tab order follows DOM order:\n${expected.map((entry) => `${entry.id} ${entry.label}`).join('\n')}`
	).toEqual(expected.map((entry) => entry.id));

	const labels = new Map(expected.map((entry) => [entry.id, entry.label]));
	const invisible = stops
		.filter((stop) => !stop.focusVisible || (stop.outline === 'none' && stop.boxShadow === 'none'))
		.map((stop) => `${stop.id} ${labels.get(stop.id) ?? ''}`);
	expect(invisible, 'stops without a visible :focus-visible ring').toEqual([]);
});
