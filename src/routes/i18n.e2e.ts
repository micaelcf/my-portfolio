import { expect, test } from '../e2e/fixtures.ts';

const MARKER = { en: 'Get in touch', pt: 'Fale comigo' };

test('ssr locale: / renders English and /pt renders pt-BR', async ({ request }) => {
	const en = await (await request.get('/')).text();
	expect(en).toContain('<html lang="en"');
	expect(en).toContain(MARKER.en);
	expect(en).not.toContain(MARKER.pt);

	const pt = await (await request.get('/pt')).text();
	expect(pt).toContain('<html lang="pt-BR"');
	expect(pt).toContain(MARKER.pt);
	expect(pt).not.toContain(MARKER.en);
});

// URLs that match no route (or that the `lang` matcher rejects) never reach `[[lang=lang]]`: the
// root error page renders them, still localized by the path, after hydration too.
for (const [path, lang, heading, home] of [
	['/no-such-page', 'en', 'Page not found', '/'],
	['/pt/no-such-page', 'pt-BR', 'Página não encontrada', '/pt']
] as const) {
	test(`unmatched url: ${path} is a localized 404 with a link home`, async ({ page }) => {
		const response = await page.goto(path, { waitUntil: 'networkidle' });
		expect(response?.status()).toBe(404);
		await expect(page.locator('html')).toHaveAttribute('lang', lang);
		await expect(page.locator('main [data-error-page] h1')).toHaveText(heading);
		await expect(page).toHaveTitle(heading);
		expect(
			await page
				.locator('[data-error-page] a')
				.evaluate((a: HTMLAnchorElement) => new URL(a.href).pathname)
		).toBe(home);
	});
}

// Links preload on hover (`data-sveltekit-preload-data="hover"`), which runs the target's load. A
// preload must not switch the page being read: only following the link does.
test('hovering the other locale does not translate the page; clicking does', async ({ page }) => {
	await page.goto('/', { waitUntil: 'networkidle' });
	const pt = page.locator('[data-locale-switch] a[hreflang="pt-BR"]');
	const preload = page.waitForResponse((response) => response.url().includes('/pt/__data.json'));
	await pt.hover();
	await preload;
	await page.waitForLoadState('networkidle');
	await expect(page.getByText(MARKER.en).first()).toBeVisible();
	await expect(page.getByText(MARKER.pt)).toHaveCount(0);
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	await pt.click();
	await expect(page).toHaveURL(/\/pt$/);
	await expect(page.getByText(MARKER.pt).first()).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');

	// And back: hovering EN on /pt keeps pt-BR, clicking returns to English.
	const en = page.locator('[data-locale-switch] a[hreflang="en"]');
	await en.hover();
	await page.waitForLoadState('networkidle');
	await expect(page.getByText(MARKER.pt).first()).toBeVisible();
	await en.click();
	await expect(page.getByText(MARKER.en).first()).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('concurrent requests never mix locales', async ({ request }) => {
	const paths = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? '/' : '/pt'));
	const bodies = await Promise.all(paths.map(async (path) => (await request.get(path)).text()));
	bodies.forEach((body, i) => {
		const [own, other] = paths[i] === '/' ? [MARKER.en, MARKER.pt] : [MARKER.pt, MARKER.en];
		expect(body).toContain(own);
		expect(body).not.toContain(other);
	});
});
