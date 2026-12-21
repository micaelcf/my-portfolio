import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import postgres from 'postgres';
import sharp from 'sharp';
import { fixtureDoc } from '../lib/content/__fixtures__/docs.ts';
import { expect, test } from '../e2e/fixtures.ts';

// The e2e seed (scripts/seed.ts) publishes the fixture profile without an avatar and uploads no
// résumé. These tests need both, so they arrange them through the real upload endpoint as the
// owner, then attach them with SQL. Idempotent: global setup reseeds before every run, and a
// retried worker may run this again.

const profile = fixtureDoc('profile');
const experience = fixtureDoc('experience');
const testimonial = fixtureDoc('testimonial');
const SECTIONS = ['work', 'experience', 'toolkit', 'testimonials', 'about', 'contact'];
// scripts/seed.ts publishes roles at Acme Cloud (2023-03), Northwind Payments (2020-01) and Globex
// (2017-06, the earliest), plus two published projects and one draft.
const today = new Date();
const SEEDED_YEARS = Math.floor(
	(today.getUTCFullYear() * 12 + today.getUTCMonth() - (2017 * 12 + 5)) / 12
);

type Box = { x: number; y: number; width: number; height: number };

function ownerCookie(): string {
	const cookie = JSON.parse(readFileSync('.data/e2e-session.json', 'utf8')) as {
		name: string;
		value: string;
	};
	return `${cookie.name}=${cookie.value}`;
}

async function upload(bytes: Buffer, name: string, mimeType: string): Promise<string> {
	const origin = process.env.ORIGIN ?? 'http://localhost:4173';
	const api = await playwrightRequest.newContext({
		baseURL: origin,
		extraHTTPHeaders: { cookie: ownerCookie(), origin }
	});
	try {
		const response = await api.post('/api/admin/media', {
			multipart: { file: { name, mimeType, buffer: bytes } }
		});
		expect(response.status(), await response.text()).toBe(200);
		const { assetId } = (await response.json()) as { assetId: string };
		return assetId;
	} finally {
		await api.dispose();
	}
}

async function arrangeAvatarAndResumes() {
	const sql = postgres(process.env.DATABASE_URL ?? '', { max: 1, onnotice: () => {} });
	try {
		const [row] = await sql<{ avatar: unknown }[]>`
			select published->'avatar' as avatar from entry where kind = 'profile'`;
		if (!row?.avatar) {
			const png = await sharp({
				create: { width: 900, height: 900, channels: 3, background: '#4d7c0f' }
			})
				.png()
				.toBuffer();
			const assetId = await upload(png, 'portrait.png', 'image/png');
			const ref = { assetId, alt: { en: 'Portrait', 'pt-BR': 'Retrato' } };
			await sql`
				update entry
				set published = jsonb_set(published, '{avatar}', ${sql.json(ref)}::jsonb),
					draft = jsonb_set(draft, '{avatar}', ${sql.json(ref)}::jsonb)
				where kind = 'profile'`;
		}
		const present = new Set(
			(await sql<{ locale: string }[]>`select locale from resume_file`).map((r) => r.locale)
		);
		for (const locale of ['en', 'pt-BR'].filter((l) => !present.has(l))) {
			const pdf = Buffer.from(`%PDF-1.4\n% e2e résumé ${locale}\n%%EOF\n`, 'utf8');
			const assetId = await upload(pdf, `resume-${locale}.pdf`, 'application/pdf');
			await sql`
				insert into resume_file (locale, asset_id) values (${locale}, ${assetId})
				on conflict (locale) do nothing`;
		}
	} finally {
		await sql.end();
	}
}

test.beforeAll(async () => {
	await arrangeAvatarAndResumes();
});

/** Waits until the page is hydrated (the Now strip clock only renders client-side). */
async function hydrated(page: Page) {
	await expect(page.locator('[data-now-strip] [data-local-time]')).not.toHaveText('--:--');
}

async function box(page: Page, selector: string): Promise<Box> {
	return page.locator(selector).evaluate((el) => {
		const r = el.getBoundingClientRect();
		return { x: r.x, y: r.y, width: r.width, height: r.height };
	});
}

function within1px(a: Box, b: Box): boolean {
	return (
		Math.abs(a.x - b.x) <= 1 &&
		Math.abs(a.y - b.y) <= 1 &&
		Math.abs(a.width - b.width) <= 1 &&
		Math.abs(a.height - b.height) <= 1
	);
}

async function scrollTo(page: Page, top: number) {
	await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
	// Let the scroll-linked controller run its rAF.
	await page.evaluate(() => {
		const { promise, resolve } = Promise.withResolvers<void>();
		requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
		return promise;
	});
}

test('hero: greeting, seeded headline and CTAs in EN; pt-BR greeting and headline on /pt', async ({
	page
}) => {
	// The server HTML carries the greeting once, as plain text (no letter spans).
	const html = await (await page.request.get('/')).text();
	const ssrH1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '';
	expect(ssrH1).not.toContain('class="letter"');
	expect(
		ssrH1
			.replace(/<[^>]+>/g, '')
			.replace(/\s+/g, ' ')
			.trim()
	).toBe(`Hi, I'm ${profile.name}.`);

	await page.goto('/');
	const h1 = page.locator('h1');
	await expect(h1).toHaveCount(1);
	// Once mounted the name splits into letters: the h1 keeps the greeting as its accessible name.
	await expect(h1.locator('.letter').first()).toBeAttached();
	await expect(h1).toHaveAccessibleName(`Hi, I'm ${profile.name}.`);
	await expect(h1).toHaveText(`Hi, I'm ${profile.name}.`);
	// RF-054: only the name is split into spring letters (the spring also boxes the full stop that
	// ends its last word; the dock never flies it).
	expect((await h1.locator('.letter').allTextContents()).join('').replace(/\.$/, '')).toBe(
		profile.name.replace(/\s+/g, '')
	);
	const hero = page.locator('[data-hero]');
	await expect(hero.locator('h1')).toHaveCount(1);
	await expect(hero).toContainText(profile.headline.en);
	await expect(hero.locator('a[href="#work"]')).toHaveCount(1);
	await expect(hero.locator('a[href="#contact"]')).toHaveCount(1);

	await page.goto('/pt');
	await expect(page.locator('h1')).toHaveAccessibleName(`Olá, eu sou ${profile.name}.`);
	await expect(page.locator('h1')).toHaveText(`Olá, eu sou ${profile.name}.`);
	await expect(page.locator('[data-hero]')).toContainText(profile.headline['pt-BR']);
	await expect(page.locator('[data-hero]')).not.toContainText(profile.headline.en);
});

test('portrait lcp: explicit size, high fetch priority, fully opaque at load', async ({ page }) => {
	// Read as soon as `load` resolves (Obscura drops init scripts under concurrent contexts, so no
	// in-page load listener).
	await page.goto('/', { waitUntil: 'load' });
	const atLoad = await page
		.locator('[data-hero] [data-dock-portrait] img')
		.evaluate((img: HTMLImageElement) => ({
			ready: document.readyState,
			width: img.getAttribute('width'),
			height: img.getAttribute('height'),
			priority: img.getAttribute('fetchpriority'),
			opacity: getComputedStyle(img).opacity
		}));
	expect(atLoad.ready).toBe('complete');
	expect(Number(atLoad.width)).toBeGreaterThan(0);
	expect(Number(atLoad.height)).toBeGreaterThan(0);
	expect(atLoad.priority).toBe('high');
	expect(atLoad.opacity).toBe('1');
});

test('split: right column sections in order after the hero; left column identity and links', async ({
	page
}) => {
	await page.setViewportSize({ width: 1366, height: 860 });
	await page.goto('/');
	const order = await page.evaluate(() => {
		const hero = document.querySelector('[data-hero]');
		const right = document.querySelector('[data-home-right]');
		return {
			afterHero:
				!!hero &&
				!!right &&
				!!(hero.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING),
			ids: [...(right?.querySelectorAll(':scope > section') ?? [])].map((s) => s.id)
		};
	});
	expect(order.afterHero).toBe(true);
	expect(order.ids).toEqual(SECTIONS);

	const left = page.locator('[data-home-aside]');
	await expect(left).toContainText(profile.name);
	// The location lives in the hero's row only.
	await expect(left).not.toContainText(profile.location.en);
	await expect(left).toContainText(profile.headline.en);
	const hrefs = await left
		.locator('a')
		.evaluateAll((links: HTMLAnchorElement[]) => links.map((a) => a.href));
	const paths = hrefs.map((href) => new URL(href).pathname);
	expect(paths.some((p) => p === '/resume.pdf' || p === '/pt/resume.pdf')).toBe(true);
	expect(hrefs).toContain(new URL(profile.githubUrl).href);
	expect(hrefs).toContain(new URL(profile.linkedinUrl).href);
});

test('scrollspy: #work in view marks only the Work index link', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 860 });
	await page.goto('/');
	await hydrated(page);
	await page
		.locator('#work')
		.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
	const current = page.locator('[data-home-aside] nav a[aria-current="true"]');
	await expect(current).toHaveCount(1);
	await expect(current).toHaveAttribute('href', '#work');
	await expect(page.locator('[data-home-aside] nav a')).toHaveCount(SECTIONS.length);
});

for (const viewport of [
	{ width: 1366, height: 860 },
	{ width: 390, height: 844 }
]) {
	test(`dock flies the portrait and, staggered, the name onto the left column at ${viewport.width}×${viewport.height}`, async ({
		page
	}) => {
		await page.setViewportSize(viewport);
		await page.goto('/');
		await expect(page.locator('[data-dock-portrait][data-dock="ready"]')).toHaveCount(1);
		const hero = await box(page, '[data-hero-slot]');
		const travel = await page
			.locator('[data-hero]')
			.evaluate((el: HTMLElement) => el.offsetHeight * 0.7);

		/** Distance (px) from each hero name letter's centre to its left-column twin's. */
		const gaps = () =>
			page.evaluate(() => {
				const letters = [...document.querySelectorAll<HTMLElement>('[data-hero-name] .letter')];
				const twins = [...document.querySelectorAll<HTMLElement>('[data-aside-letter]')];
				return letters.map((letter, i) => {
					const a = letter.getBoundingClientRect();
					const b = twins[i].getBoundingClientRect();
					return Math.hypot(
						a.left + a.width / 2 - (b.left + b.width / 2),
						a.top + a.height / 2 - (b.top + b.height / 2)
					);
				});
			});

		// Mid-flight: the first letter is further along than the last.
		await scrollTo(page, travel * 0.45);
		await expect
			.poll(async () => {
				const g = await gaps();
				return g.length > 1 && g[0] < g[g.length - 1] - 4;
			})
			.toBe(true);

		await scrollTo(page, viewport.height * 1.5);
		await expect
			.poll(async () => {
				const [portrait, slot] = await Promise.all([
					box(page, '[data-dock-portrait]'),
					box(page, '[data-dock-slot]')
				]);
				return within1px(portrait, slot) && slot.width > 0 && slot.width < hero.width;
			})
			.toBe(true);
		// Landed: the left column's static avatar and letters take over from the flown ones.
		await expect(page.locator('[data-dock-slot]')).toHaveAttribute('data-dock', 'docked');
		await expect(page.locator('[data-dock-portrait]')).toBeHidden();
		await expect(page.locator('[data-dock-slot] img')).toBeVisible();
		await expect.poll(async () => (await gaps()).every((gap) => gap < 1.5)).toBe(true);
		expect(
			await page.evaluate(() => ({
				twins: [...document.querySelectorAll<HTMLElement>('[data-aside-letter]')].every(
					(letter) => getComputedStyle(letter).opacity === '1'
				),
				flown: [...document.querySelectorAll<HTMLElement>('[data-hero-name] .letter')].every(
					(letter) => getComputedStyle(letter).visibility === 'hidden'
				)
			}))
		).toEqual({ twins: true, flown: true });

		// Back to the top: everything returns to the hero.
		await scrollTo(page, 0);
		await expect
			.poll(async () => {
				const [portrait, slot] = await Promise.all([
					box(page, '[data-dock-portrait]'),
					box(page, '[data-hero-slot]')
				]);
				return within1px(portrait, slot) && (await gaps()).every((gap) => gap > 20);
			})
			.toBe(true);
		await expect(page.locator('[data-dock-portrait]')).toBeVisible();
	});
}

test.describe('reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('dock reduced: nothing flies; the left column shows its own avatar and name', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1366, height: 860 });
		await page.goto('/');
		expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
			true
		);
		await hydrated(page);
		const heroHeight = await page
			.locator('[data-hero]')
			.evaluate((el) => el.getBoundingClientRect().height);
		for (const fraction of [0.3, 0.6, 1.2]) {
			await scrollTo(page, heroHeight * fraction);
			const [portrait, heroSlot] = await Promise.all([
				box(page, '[data-dock-portrait]'),
				box(page, '[data-hero-slot]')
			]);
			expect(within1px(portrait, heroSlot), `at ${fraction} of the hero`).toBe(true);
		}
		await expect(page.locator('[data-dock-portrait]')).not.toHaveAttribute('data-dock');
		await expect(page.locator('[data-dock-slot] img')).toBeVisible();
		expect(
			await page.evaluate(() =>
				[...document.querySelectorAll<HTMLElement>('[data-aside-letter]')].every(
					(letter) => getComputedStyle(letter).opacity === '1'
				)
			)
		).toBe(true);
	});
});

test('testimonials: the seeded quote with author, title, relation, LinkedIn and translation note per locale', async ({
	page
}) => {
	// The seeded testimonial was written in pt-BR and has no avatar.
	await page.goto('/');
	const section = page.locator('section#testimonials');
	await expect(section.getByRole('heading', { level: 2 })).toHaveText('What people say');
	const tile = section.locator('[data-testimonial]');
	await expect(tile).toHaveCount(1);
	await expect(tile.locator('blockquote')).toHaveText(testimonial.quote.en);
	await expect(tile).toContainText(testimonial.author);
	await expect(tile).toContainText(testimonial.authorTitle.en);
	await expect(tile).toContainText(testimonial.relation.en);
	await expect(tile.locator('[data-translated]')).toHaveText('Translated from Portuguese');
	await expect(tile.locator('img')).toHaveCount(0);
	await expect(tile.locator('figcaption > [aria-hidden="true"]')).toHaveText('JL');
	await expect(
		tile.getByRole('link', { name: `${testimonial.author} on LinkedIn` })
	).toHaveAttribute('href', testimonial.authorUrl ?? '');
	await expect(page.locator('[data-home-aside] nav a[href="#testimonials"]')).toHaveCount(1);

	await page.goto('/pt');
	const pt = page.locator('section#testimonials [data-testimonial]');
	await expect(pt.locator('blockquote')).toHaveText(testimonial.quote['pt-BR']);
	await expect(pt).toContainText(testimonial.authorTitle['pt-BR']);
	await expect(pt).toContainText(testimonial.relation['pt-BR']);
	await expect(pt.locator('[data-translated]')).toHaveCount(0);
});

test('now strip: current role and company, location, local time, résumé links', async ({
	page
}) => {
	await page.goto('/');
	const strip = page.locator('[data-now-strip]');
	await expect(strip.locator('[data-now-role]')).toHaveText(experience.title.en);
	await expect(strip.locator('[data-now-company]')).toHaveText(experience.company);
	await expect(strip.locator('[data-now-location]')).toHaveText(profile.location.en);

	const time = strip.locator('[data-local-time]');
	await expect(time).toHaveText(/^\d{2}:\d{2}$/);
	const shown = (await time.textContent()) ?? '';
	const expected = [0, 60_000].map((offset) =>
		new Intl.DateTimeFormat('en-GB', {
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23',
			timeZone: profile.timezone
		}).format(Date.now() - offset)
	);
	expect(expected).toContain(shown);

	const paths = await strip
		.locator('a')
		.evaluateAll((links: HTMLAnchorElement[]) => links.map((a) => new URL(a.href).pathname));
	expect(paths).toEqual(expect.arrayContaining(['/resume.pdf', '/pt/resume.pdf']));
});

test('now strip metrics: seeded values count up; no GitHub tiles when GitHub is not configured', async ({
	page,
	request
}) => {
	// The e2e env has no GITHUB_TOKEN.
	const api = await request.get('/api/github');
	expect(api.status()).toBe(503);
	expect(api.headers()['cache-control']).toBe('no-store');

	await page.goto('/');
	const metrics = page.locator('[data-now-strip] [data-now-metrics]');
	const years = metrics.locator('[data-metric="years"]');
	await expect(years.locator('dd')).toHaveText(`${SEEDED_YEARS}+`);
	await expect(years.locator('dt')).toHaveText('Years building software');
	await expect(metrics.locator('[data-metric="companies"] dd')).toHaveText('3');
	await expect(metrics.locator('[data-metric="companies"] dt')).toHaveText('Companies worked with');
	await expect(metrics.locator('[data-metric="case-studies"] dd')).toHaveText('2');
	await expect(metrics.locator('[data-metric="case-studies"] dt')).toHaveText(
		'Published case studies'
	);
	await expect(metrics.locator('[data-github-metric]')).toHaveCount(0);
	await expect(metrics.locator('[data-metric="contributions"], [data-metric="repos"]')).toHaveCount(
		0
	);
});

// Edge: Obscura never reports an intersection for an element inserted after load, so a tile that
// mounts when the response arrives would wait at 0 there.
test('now strip metrics: GitHub tiles hold their space while loading, then show the numbers in the page locale @chromium', async ({
	page
}) => {
	const gate = Promise.withResolvers<void>();
	await page.route('**/api/github', async (route) => {
		await gate.promise;
		await route.fulfill({ json: { contributions: 1234, publicRepos: 56 } });
	});
	await page.goto('/pt');
	const metrics = page.locator('[data-now-metrics]');
	await expect(metrics.locator('[data-github-metric][aria-busy="true"]')).toHaveCount(2);
	await expect(metrics.locator('[data-metric="case-studies"] dd')).toHaveText('2');
	const loading = await box(page, '[data-now-metrics]');

	gate.resolve();
	const contributions = metrics.locator('[data-metric="contributions"]');
	await expect(contributions.locator('dd')).toHaveText('1.234');
	await expect(contributions.locator('dt')).toHaveText('Contribuições no último ano');
	await expect(metrics.locator('[data-metric="repos"] dd')).toHaveText('56');
	await expect(metrics.locator('[data-metric="repos"] dt')).toHaveText('Repositórios públicos');
	expect(within1px(await box(page, '[data-now-metrics]'), loading)).toBe(true);
});

test.describe('clipboard', () => {
	test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

	test('copy email writes the seeded email and shows Copied @chromium', async ({ page }) => {
		await page.goto('/');
		await hydrated(page);
		const control = page.locator('[data-copy-email]');
		await expect(control).not.toContainText('Copied');
		await control.click();
		await expect(control).toHaveText('Copied');
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(profile.email);
	});
});

test.describe('without JavaScript', () => {
	test.use({ contextOptions: { javaScriptEnabled: false } });

	for (const viewport of [
		{ width: 1366, height: 860 },
		{ width: 390, height: 844 }
	]) {
		test(`no hidden content in the hero or first viewport at ${viewport.width}×${viewport.height}`, async ({
			page
		}) => {
			await page.setViewportSize(viewport);
			await page.goto('/', { waitUntil: 'load' });
			// JS really is off: the client-only clock never rendered.
			await expect(page.locator('[data-now-strip] [data-local-time]')).toHaveText('--:--');
			const hidden = await page.evaluate(() => {
				const hero = document.querySelector('[data-hero]');
				return [...document.body.querySelectorAll('*')]
					.filter((el) => {
						const r = el.getBoundingClientRect();
						const inFirstViewport = r.bottom > 0 && r.top < window.innerHeight;
						return (hero?.contains(el) || inFirstViewport) && getComputedStyle(el).opacity === '0';
					})
					.map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
			});
			expect(hidden).toEqual([]);
			await expect(page.locator('[data-hero] h1')).toHaveCount(1);
		});
	}

	test('now strip metrics show their final values and no GitHub placeholders', async ({ page }) => {
		await page.goto('/', { waitUntil: 'load' });
		const metrics = page.locator('[data-now-metrics]');
		await expect(metrics.locator('[data-metric="years"] dd')).toHaveText(`${SEEDED_YEARS}+`);
		await expect(metrics.locator('[data-metric="years"] dd')).toBeVisible();
		await expect(metrics.locator('[data-metric="companies"] dd')).toHaveText('3');
		await expect(metrics.locator('[data-metric="case-studies"] dd')).toHaveText('2');
		const github = await metrics
			.locator('[data-github-metric]')
			.evaluateAll((tiles) => tiles.map((tile) => getComputedStyle(tile).display));
		expect(github).toEqual(['none', 'none']);
	});
});
