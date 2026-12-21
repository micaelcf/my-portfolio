import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import postgres from 'postgres';
import sharp from 'sharp';
import { fixtureDoc } from '../lib/content/__fixtures__/docs.ts';
import { expect, test } from '../e2e/fixtures.ts';

declare global {
	interface Window {
		__viewTransitions?: number;
		__clientNav?: boolean;
	}
}

// Seeded by scripts/seed.ts (--target e2e): two published projects (the fixture project and the
// confidential `payments-risk-engine`), one draft-only (`design-system`), three experiences, two
// education/skill entries from fixtures, one certification. Seeded entries have no OG images.

const ORIGIN = process.env.ORIGIN ?? 'http://localhost:4173';
const project = fixtureDoc('project');
const SLUG = project.slug;
const PUBLISHED = [SLUG, 'payments-risk-engine'];
const DRAFT_ONLY = 'design-system';

const absolute = (path: string) => new URL(path, ORIGIN).href;
const byText = (a: string, b: string) => a.localeCompare(b);

/** Hydration signal: the home Now strip clock renders client-side only. */
async function hydrated(page: Page) {
	await expect(page.locator('[data-now-strip] [data-local-time]')).not.toHaveText('--:--');
}

/**
 * Gives the fixture project per-locale OG cards (what publishing from the backoffice generates):
 * one `og` asset with a PNG blob per locale, linked from `entry.og_assets`. Idempotent.
 */
async function arrangeProjectOg(): Promise<{ en: string; 'pt-BR': string }> {
	const sql = postgres(process.env.DATABASE_URL ?? '', { max: 1, onnotice: () => {} });
	try {
		const hashOf = async (assetId: string) => {
			const [blob] = await sql<{ hash: string }[]>`
				select hash from media_blob where asset_id = ${assetId} and format = 'png'`;
			return blob.hash;
		};
		const [existing] = await sql<{ og: { en: string; 'pt-BR': string } | null }[]>`
			select og_assets as og from entry where kind = 'project' and slug = ${SLUG}`;
		if (existing?.og) {
			return { en: await hashOf(existing.og.en), 'pt-BR': await hashOf(existing.og['pt-BR']) };
		}
		const ids: Record<string, string> = {};
		const hashes: Record<string, string> = {};
		for (const [locale, background] of [
			['en', '#bef264'],
			['pt-BR', '#34d399']
		] as const) {
			const png = await sharp({ create: { width: 1200, height: 630, channels: 3, background } })
				.png()
				.toBuffer();
			const hash = createHash('sha256').update(png).digest('hex');
			const [asset] = await sql<{ id: string }[]>`
				insert into media_asset (kind, original_name, width, height)
				values ('og', ${`og-${SLUG}-${locale}.png`}, 1200, 630) returning id`;
			await sql`
				insert into media_bytes (hash, bytes) values (${hash}, ${png})
				on conflict (hash) do nothing`;
			await sql`
				insert into media_blob (asset_id, hash, format, width, size)
				values (${asset.id}, ${hash}, 'png', 1200, ${png.length})`;
			ids[locale] = asset.id;
			hashes[locale] = hash;
		}
		await sql`
			update entry set og_assets = ${sql.json({ en: ids.en, 'pt-BR': ids['pt-BR'] })}::jsonb
			where kind = 'project' and slug = ${SLUG}`;
		return { en: hashes.en, 'pt-BR': hashes['pt-BR'] };
	} finally {
		await sql.end();
	}
}

test('projects: index lists published only, case study renders, unknown slug is a localized 404', async ({
	page
}) => {
	await page.goto('/projects');
	const cards = page.locator('[data-project-card]');
	await expect(cards).toHaveCount(2);
	const slugs = await cards.evaluateAll((els) =>
		els.map((el) => el.getAttribute('data-project-card') ?? '')
	);
	expect(slugs.toSorted(byText)).toEqual(PUBLISHED.toSorted(byText));
	expect(slugs).not.toContain(DRAFT_ONLY);

	await page.goto(`/projects/${SLUG}`);
	await expect(page.locator('h1')).toHaveText(project.title.en);
	const prose = page.locator('.prose');
	await expect(prose.locator('h2').first()).toHaveText('Problem');
	await expect(prose.locator('strong')).toHaveText('minutes');
	await expect(prose).toContainText('Propagation checks took minutes.');
	await expect(prose).not.toContainText('**');

	const response = await page.goto('/projects/nope');
	expect(response?.status()).toBe(404);
	await expect(page.locator('[data-error-page] h1')).toHaveText('Page not found');

	const pt = await page.goto('/pt/projects/nope');
	expect(pt?.status()).toBe(404);
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
	await expect(page.locator('[data-error-page] h1')).toHaveText('Página não encontrada');
});

/** Uploads a PDF through the real endpoint as the seeded owner; returns its asset id. */
async function uploadPdf(bytes: Buffer, name: string): Promise<string> {
	const cookie = JSON.parse(readFileSync('.data/e2e-session.json', 'utf8')) as {
		name: string;
		value: string;
	};
	const api = await playwrightRequest.newContext({
		baseURL: ORIGIN,
		extraHTTPHeaders: { cookie: `${cookie.name}=${cookie.value}`, origin: ORIGIN }
	});
	try {
		const response = await api.post('/api/admin/media', {
			multipart: { file: { name, mimeType: 'application/pdf', buffer: bytes } }
		});
		expect(response.status(), await response.text()).toBe(200);
		const { assetId } = (await response.json()) as { assetId: string };
		return assetId;
	} finally {
		await api.dispose();
	}
}

test('resume: experiences, education, the certification and skill groups', async ({ page }) => {
	// Download links follow `resume_file`: none while no PDF exists, one per uploaded locale after.
	// Rows are removed and put back (same assets) so the test does not depend on run order.
	const sql = postgres(process.env.DATABASE_URL ?? '', { max: 1, onnotice: () => {} });
	type ResumeRow = { locale: string; asset_id: string; uploaded_at: Date };
	const saved = await sql<ResumeRow[]>`
		delete from resume_file returning locale, asset_id, uploaded_at`;
	let restored = false;
	const restore = async (rows: ResumeRow[]) => {
		if (rows.length > 0) {
			await sql`insert into resume_file ${sql(rows, 'locale', 'asset_id', 'uploaded_at')}
				on conflict (locale) do nothing`;
		}
		restored = true;
	};
	try {
		await page.goto('/resume');
		await expect(page.locator('[data-resume-section="experience"]')).toBeVisible();
		await expect(page.locator('[data-resume-downloads]')).toHaveCount(0);

		if (saved.length === 2) await restore(saved);
		else {
			const fresh: ResumeRow[] = [];
			for (const locale of ['en', 'pt-BR']) {
				const pdf = Buffer.from(`%PDF-1.4\n% e2e résumé ${locale}\n%%EOF\n`, 'utf8');
				const assetId = await uploadPdf(pdf, `resume-${locale}.pdf`);
				fresh.push({ locale, asset_id: assetId, uploaded_at: new Date() });
			}
			await restore(fresh);
		}
		await page.goto('/resume');
		const paths = await page
			.locator('[data-resume-downloads] a')
			.evaluateAll((links: HTMLAnchorElement[]) => links.map((a) => new URL(a.href).pathname));
		expect(paths.toSorted(byText)).toEqual(['/pt/resume.pdf', '/resume.pdf']);
	} finally {
		if (!restored) await restore(saved);
		await sql.end();
	}

	const experience = page.locator('[data-resume-section="experience"]');
	for (const company of ['Acme Cloud', 'Northwind Payments', 'Globex']) {
		await expect(experience).toContainText(company);
	}
	const education = fixtureDoc('education');
	await expect(page.locator('[data-resume-section="education"]')).toContainText(
		education.institution
	);
	await expect(page.locator('[data-resume-section="education"]')).toContainText(
		education.degree.en
	);
	const certification = fixtureDoc('certification');
	await expect(page.locator('[data-resume-section="certifications"]')).toContainText(
		certification.name.en
	);
	const skills = page.locator('[data-resume-section="skills"]');
	await expect(skills).toContainText(fixtureDoc('skill_group').name.en);
	await expect(skills).toContainText('Back-end');
	for (const skill of ['Svelte', 'Node.js', 'PostgreSQL'])
		await expect(skills).toContainText(skill);
});

test('locale links: switcher maps to the same project; hreflang and canonical are absolute on ORIGIN', async ({
	page
}) => {
	await page.goto(`/projects/${SLUG}`);
	const toPt = page.locator('[data-locale-switch] a[hreflang="pt-BR"]');
	expect(await toPt.evaluate((a: HTMLAnchorElement) => new URL(a.href).pathname)).toBe(
		`/pt/projects/${SLUG}`
	);

	const head = async () =>
		page.evaluate(() => {
			const alternates: Record<string, string | null> = {};
			for (const link of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) {
				alternates[link.getAttribute('hreflang') ?? ''] = link.getAttribute('href');
			}
			const canonical = [...document.head.querySelectorAll('link[rel="canonical"]')].map((l) =>
				l.getAttribute('href')
			);
			return { alternates, canonical };
		});

	const en = absolute(`/projects/${SLUG}`);
	const pt = absolute(`/pt/projects/${SLUG}`);
	expect(await head()).toEqual({
		alternates: { en, 'pt-BR': pt, 'x-default': en },
		canonical: [en]
	});

	// Client-side switch (the marker survives only without a full reload): `<html lang>` must follow.
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => (window.__clientNav = true));
	await toPt.click();
	await expect(page).toHaveURL(new RegExp(`/pt/projects/${SLUG}$`));
	await expect(page.locator('h1')).toHaveText(project.title['pt-BR']);
	expect(await page.evaluate(() => window.__clientNav)).toBe(true);
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
	expect(await head()).toEqual({
		alternates: { en, 'pt-BR': pt, 'x-default': en },
		canonical: [pt]
	});
	const toEn = page.locator('[data-locale-switch] a[hreflang="en"]');
	expect(await toEn.evaluate((a: HTMLAnchorElement) => new URL(a.href).pathname)).toBe(
		`/projects/${SLUG}`
	);
	await toEn.click();
	await expect(page).toHaveURL(new RegExp(`/projects/${SLUG}$`));
	await expect(page.locator('h1')).toHaveText(project.title.en);
	expect(await page.evaluate(() => window.__clientNav)).toBe(true);
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test.describe('pt browser', () => {
	test.use({ contextOptions: { locale: 'pt-BR' } });

	test('pt hint: shown on / for a pt browser, dismissal persists, never on /pt', async ({
		page
	}) => {
		await page.goto('/');
		expect(await page.evaluate(() => navigator.language)).toBe('pt-BR');
		const hint = page.locator('[data-pt-hint]');
		await expect(hint).toBeVisible();
		expect(
			await hint.locator('a').evaluate((a: HTMLAnchorElement) => new URL(a.href).pathname)
		).toBe('/pt');
		// Obscura lays `position: fixed` out against the document, not the viewport, so a pointer
		// click lands "outside the viewport"; dispatch the click on the control instead.
		await hint.locator('button').dispatchEvent('click');
		await expect(hint).toHaveCount(0);

		await page.reload();
		await hydrated(page);
		await expect(hint).toHaveCount(0);

		await page.evaluate(() => localStorage.removeItem('pt_hint_dismissed'));
		await page.goto('/pt');
		await hydrated(page);
		await expect(hint).toHaveCount(0);
	});
});

const countViewTransitions = () => {
	window.__viewTransitions = 0;
	const original = document.startViewTransition?.bind(document);
	if (!original) return;
	document.startViewTransition = ((update?: ViewTransitionUpdateCallback) => {
		window.__viewTransitions = (window.__viewTransitions ?? 0) + 1;
		return original(update);
	}) as typeof document.startViewTransition;
};

test('morph: a project card click runs one view transition onto the cs-title header @chromium', async ({
	page
}) => {
	await page.addInitScript(countViewTransitions);
	await page.goto('/');
	await hydrated(page);
	expect(await page.evaluate(() => typeof document.startViewTransition)).toBe('function');
	await page.locator(`#work [data-project-card="${SLUG}"]`).click();
	await expect(page).toHaveURL(new RegExp(`/projects/${SLUG}$`));
	await expect(page.locator('h1')).toHaveText(project.title.en);
	expect(await page.evaluate(() => window.__viewTransitions)).toBe(1);
	expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).viewTransitionName)).toBe(
		'cs-title'
	);
});

test.describe('reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('morph: no view transition under reduced motion @chromium', async ({ page }) => {
		await page.addInitScript(countViewTransitions);
		await page.goto('/');
		await hydrated(page);
		await page.locator(`#work [data-project-card="${SLUG}"]`).click();
		await expect(page).toHaveURL(new RegExp(`/projects/${SLUG}$`));
		await expect(page.locator('h1')).toHaveText(project.title.en);
		expect(await page.evaluate(() => window.__viewTransitions)).toBe(0);
	});
});

test('seo: sitemap with alternates, robots, JSON-LD graph, per-locale project og:image', async ({
	page,
	request
}) => {
	const sitemap = await request.get('/sitemap.xml');
	expect(sitemap.status()).toBe(200);
	expect(sitemap.headers()['content-type']).toContain('xml');
	const xml = await sitemap.text();
	const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
	const paths = ['/', '/projects', ...PUBLISHED.map((slug) => `/projects/${slug}`), '/resume'];
	const locs = urls.map((u) => /<loc>([^<]+)<\/loc>/.exec(u)?.[1] ?? '');
	const expected = paths.flatMap((p) => [absolute(p), absolute(p === '/' ? '/pt' : `/pt${p}`)]);
	expect(locs.toSorted(byText)).toEqual(expected.toSorted(byText));
	expect(xml).not.toContain(DRAFT_ONLY);
	for (const [i, block] of urls.entries()) {
		const path = new URL(locs[i]).pathname;
		const enPath = path === '/pt' ? '/' : path.replace(/^\/pt\//, '/');
		const ptPath = enPath === '/' ? '/pt' : `/pt${enPath}`;
		expect(block).toContain(
			`<xhtml:link rel="alternate" hreflang="en" href="${absolute(enPath)}"/>`
		);
		expect(block).toContain(
			`<xhtml:link rel="alternate" hreflang="pt-BR" href="${absolute(ptPath)}"/>`
		);
		expect(block).toContain(
			`<xhtml:link rel="alternate" hreflang="x-default" href="${absolute(enPath)}"/>`
		);
	}

	const robots = await request.get('/robots.txt');
	expect(robots.status()).toBe(200);
	expect((await robots.text()).split('\n').map((line) => line.trim())).toContain(
		'Disallow: /admin'
	);

	await page.goto('/');
	const ld = await page
		.locator('script[type="application/ld+json"]')
		.evaluateAll((scripts) =>
			scripts.map((s) => JSON.parse(s.textContent ?? '') as Record<string, unknown>)
		);
	// One connected graph per page: the Person carries the stable id every page points at.
	const graphOf = (blocks: Record<string, unknown>[]) => {
		expect(blocks).toHaveLength(1);
		return blocks[0]['@graph'] as Record<string, unknown>[];
	};
	const personId = `${new URL(ORIGIN).origin}/#person`;
	const home = graphOf(ld);
	expect(home.map((n) => n['@type'])).toEqual(['WebSite', 'Person', 'ProfilePage']);
	expect(home.find((n) => n['@type'] === 'Person')).toMatchObject({
		'@id': personId,
		name: fixtureDoc('profile').name
	});
	expect(await page.locator('meta[property="og:locale:alternate"]').getAttribute('content')).toBe(
		'pt_BR'
	);

	const og = await arrangeProjectOg();
	for (const [path, locale] of [
		[`/projects/${SLUG}`, 'en'],
		[`/pt/projects/${SLUG}`, 'pt-BR']
	] as const) {
		await page.goto(path);
		const content = await page.locator('meta[property="og:image"]').getAttribute('content');
		expect(content).toBe(absolute(`/media/${og[locale]}.png`));
		const study = graphOf(
			await page
				.locator('script[type="application/ld+json"]')
				.evaluateAll((scripts) =>
					scripts.map((s) => JSON.parse(s.textContent ?? '') as Record<string, unknown>)
				)
		);
		expect(study.find((n) => n['@type'] === 'Article')).toMatchObject({
			'@id': `${absolute(path)}#article`,
			headline: project.title[locale],
			inLanguage: locale,
			author: { '@id': personId },
			image: [absolute(`/media/${og[locale]}.png`)]
		});
		expect(study.find((n) => n['@type'] === 'BreadcrumbList')).toBeTruthy();
		expect(
			await page.locator('link[rel="alternate"][type="text/markdown"]').getAttribute('href')
		).toBe(absolute(`${path}.md`));
		const image = await request.get(`/media/${og[locale]}.png`);
		expect(image.status()).toBe(200);
		expect(image.headers()['content-type']).toBe('image/png');
	}
});
