import { fixtureDoc } from '../lib/content/__fixtures__/docs.ts';
import { expect, test } from '../e2e/fixtures.ts';

// Seeded by scripts/seed.ts (--target e2e): the fixture project and `payments-risk-engine` are
// published, `design-system` is draft-only (see public.e2e.ts).

const ORIGIN = process.env.ORIGIN ?? 'http://localhost:4173';
const project = fixtureDoc('project');
const SLUG = project.slug;
const DRAFT_ONLY = 'design-system';

const absolute = (path: string) => new URL(path, ORIGIN).href;

test('discovery: Markdown twins beside the case-study pages, 404 for unknown or draft slugs', async ({
	request
}) => {
	for (const [prefix, title] of [
		['', project.title.en],
		['/pt', project.title['pt-BR']]
	] as const) {
		const twin = await request.get(`${prefix}/projects/${SLUG}.md`);
		expect(twin.status()).toBe(200);
		expect(twin.headers()['content-type']).toBe('text/markdown; charset=utf-8');
		expect(twin.headers()['link']).toBe(
			`<${absolute(`${prefix}/projects/${SLUG}`)}>; rel="canonical"`
		);
		expect((await twin.text()).startsWith(`# ${title}\n`)).toBe(true);

		// The page route keeps its own URL: `[slug]` doesn't take `.md`, `[slug].md` doesn't take the page.
		const html = await request.get(`${prefix}/projects/${SLUG}`);
		expect(html.status()).toBe(200);
		expect(html.headers()['content-type']).toContain('text/html');
	}
	for (const slug of ['no-such-project', DRAFT_ONLY]) {
		expect((await request.get(`/projects/${slug}.md`)).status()).toBe(404);
		expect((await request.get(`/pt/projects/${slug}.md`)).status()).toBe(404);
	}
});

test('discovery: llms files, robots Content-Signal and sitemap lastmod', async ({ request }) => {
	const llms = await request.get('/llms.txt');
	expect(llms.status()).toBe(200);
	expect(llms.headers()['content-type']).toBe('text/plain; charset=utf-8');
	const text = await llms.text();
	expect(text).toMatch(/^# .+\n\n> .+\n/);
	expect(text).toContain(`(${absolute(`/projects/${SLUG}.md`)}): ${project.pitch.en}`);
	expect(text).toContain(`(${absolute(`/pt/projects/${SLUG}.md`)})`);
	expect(text).not.toContain(DRAFT_ONLY);

	const full = await request.get('/llms-full.txt');
	expect(full.status()).toBe(200);
	expect(await full.text()).toContain(`- Canonical: ${absolute(`/projects/${SLUG}`)}\n`);

	const robots = (await (await request.get('/robots.txt')).text()).split('\n');
	expect(robots).toContain('Content-Signal: search=yes, ai-input=yes, ai-train=yes');
	expect(robots.indexOf('Content-Signal: search=yes, ai-input=yes, ai-train=yes')).toBeGreaterThan(
		robots.indexOf('User-agent: *')
	);

	const xml = await (await request.get('/sitemap.xml')).text();
	const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
	expect(urls.length).toBeGreaterThan(0);
	for (const url of urls) expect(url).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}T[\d:.]+Z<\/lastmod>/);
});

test('routing: locale-code prefixes redirect, documents carry the security headers', async ({
	request
}) => {
	for (const [from, to] of [
		['/en', '/'],
		['/en/projects', '/projects'],
		['/pt-BR', '/pt'],
		['/pt-br/resume?x=1', '/pt/resume?x=1']
	]) {
		const response = await request.get(from, { maxRedirects: 0 });
		expect(response.status(), from).toBe(308);
		expect(new URL(response.headers()['location'], ORIGIN).href).toBe(absolute(to));
	}

	const page = await request.get(`/projects/${SLUG}`);
	expect(page.headers()).toMatchObject({
		'x-content-type-options': 'nosniff',
		'referrer-policy': 'strict-origin-when-cross-origin',
		'x-frame-options': 'DENY',
		'permissions-policy': 'camera=(), microphone=(), geolocation=()'
	});
});
