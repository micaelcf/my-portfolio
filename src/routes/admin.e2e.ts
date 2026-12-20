import { randomUUID } from 'node:crypto';
import type { Page, Request } from '@playwright/test';
import postgres from 'postgres';
import sharp from 'sharp';
import { completeness } from '../lib/content/completeness.ts';
import { emptyDoc, type DocByKind, type EntryKind, type ProjectDoc } from '../lib/content/docs.ts';
import { fixtureDoc } from '../lib/content/__fixtures__/docs.ts';
import { expect, test } from '../e2e/fixtures.ts';

// Backoffice editors (S9, C98–C107). Signed in as the seeded owner. Every test that changes data
// restores what it touched, so the seeded content other e2e files read stays as seeded.
// Tagged @chromium: Obscura never finishes hydrating the backoffice (no click handlers attach),
// so these run on the installed Edge.

test.use({ asOwner: true, contextOptions: { viewport: { width: 1440, height: 900 } } });

/** `portfolio_e2e`, set by playwright.config (never the shell's DATABASE_URL). */
const sql = postgres(process.env.DATABASE_URL ?? '', { max: 2, onnotice: () => {} });

type EntrySnapshot = {
	id: string;
	draft: DocByKind[EntryKind];
	published: DocByKind[EntryKind] | null;
	slug: string | null;
	position: number;
	featured: boolean;
	published_at: Date | null;
	og_assets: { en: string; 'pt-BR': string } | null;
};

let entries: EntrySnapshot[] = [];
let resumes: { locale: string; asset_id: string; uploaded_at: Date }[] = [];
const TAG = 'admin-e2e';

test.beforeAll(async () => {
	entries = await sql<EntrySnapshot[]>`
		select id, draft, published, slug, position, featured, published_at, og_assets from entry`;
	resumes = await sql<typeof resumes>`select locale, asset_id, uploaded_at from resume_file`;
});

/** Puts every seeded entry back and removes whatever this file created. */
test.afterEach(async () => {
	const ids = entries.map((e) => e.id);
	await sql`delete from entry where id not in ${sql(ids)}`;
	for (const e of entries) {
		await sql`
			update entry set
				draft = ${sql.json(e.draft)},
				published = ${e.published === null ? null : sql.json(e.published)},
				slug = ${e.slug}, position = ${e.position}, featured = ${e.featured},
				published_at = ${e.published_at}, og_assets = ${e.og_assets === null ? null : sql.json(e.og_assets)}
			where id = ${e.id}`;
	}
	await sql`delete from resume_file`;
	for (const r of resumes) {
		await sql`insert into resume_file (locale, asset_id, uploaded_at)
			values (${r.locale}, ${r.asset_id}, ${r.uploaded_at})`;
	}
	await sql`delete from contact_message where email like ${`%@${TAG}.invalid`}`;
	await sql`delete from media_asset where original_name like ${`${TAG}-%`}`;
});

test.afterAll(async () => {
	await sql.end();
});

/** A published project created for one test (the seeded ones are read by other e2e files). */
async function publishedProject(slug: string): Promise<{ id: string; doc: ProjectDoc }> {
	const doc: ProjectDoc = {
		...fixtureDoc('project'),
		slug,
		title: { en: `Project ${slug}`, 'pt-BR': `Projeto ${slug}` },
		cover: null,
		gallery: []
	};
	const [row] = await sql<{ id: string }[]>`
		insert into entry (kind, slug, position, draft, published, published_at)
		values ('project', ${slug}, 100, ${sql.json(doc)}, ${sql.json(doc)}, now())
		returning id`;
	return { id: row.id, doc };
}

async function draftOf(id: string): Promise<ProjectDoc> {
	const [row] = await sql<{ draft: ProjectDoc }[]>`select draft from entry where id = ${id}`;
	return row.draft;
}

/** The backoffice is client-interactive: wait until hydration has fetched everything it needs. */
const HYDRATED = { waitUntil: 'networkidle' } as const;

const field = (page: Page, label: string, locale: 'EN' | 'pt-BR') =>
	page.getByLabel(`${label} (${locale})`, { exact: true });
const toast = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });

async function newProject(page: Page): Promise<string> {
	await page.goto('/admin/projects', HYDRATED);
	await page.getByRole('button', { name: 'New project' }).click();
	await page.waitForURL(/\/admin\/projects\/[0-9a-f-]{36}$/);
	const id = page.url().split('/').at(-1) ?? '';
	await expect(page.getByTestId('entry-status')).toHaveText('Never published');
	return id;
}

/** Non-GET requests the page sends: remote commands are POSTs to `/_app/remote/…`. */
function recordMutations(page: Page): Request[] {
	const sent: Request[] = [];
	page.on('request', (request) => {
		if (request.method() !== 'GET' && request.method() !== 'HEAD') sent.push(request);
	});
	return sent;
}

test('bilingual badges: short fields side by side, the body one language per tab; pt-BR badge counts completeness() misses @chromium', async ({
	page
}) => {
	await newProject(page);

	for (const label of ['Title', 'Pitch', 'Role']) {
		const en = await field(page, label, 'EN').boundingBox();
		const pt = await field(page, label, 'pt-BR').boundingBox();
		expect(en, `${label} (EN) is visible`).not.toBeNull();
		expect(pt, `${label} (pt-BR) is visible`).not.toBeNull();
		if (!en || !pt) return;
		expect(Math.abs(en.y - pt.y), `${label}: same row`).toBeLessThan(2);
		expect(pt.x, `${label}: pt-BR to the right of EN`).toBeGreaterThanOrEqual(en.x + en.width);
	}
	await expect(field(page, 'Body', 'EN')).toBeVisible();
	await expect(field(page, 'Body', 'pt-BR')).toBeHidden();
	await page.getByRole('tab', { name: /^pt-BR/ }).click();
	await expect(field(page, 'Body', 'pt-BR')).toBeVisible();
	await page.getByRole('tab', { name: /^EN/ }).click();

	const doc = emptyDoc('project');
	doc.title.en = 'Badge counting project';
	doc.pitch.en = 'Only the English side is written.';
	doc.role.en = 'Engineer';
	doc.body.en = '## Problem\n\nNothing translated yet.';
	await field(page, 'Title', 'EN').fill(doc.title.en);
	await field(page, 'Pitch', 'EN').fill(doc.pitch.en);
	await field(page, 'Role', 'EN').fill(doc.role.en);
	await field(page, 'Body', 'EN').fill(doc.body.en);

	const missing = completeness('project', doc).missing;
	const ptMissing = missing.filter((m) => m.locale === 'pt-BR').length;
	expect(ptMissing).toBeGreaterThan(0);
	await expect(page.getByTestId('badge-pt-BR')).toHaveText(`pt-BR · ${ptMissing} missing`);
	await expect(page.getByTestId('badge-en')).toHaveText(
		missing.some((m) => m.locale === 'en')
			? `EN · ${missing.filter((m) => m.locale === 'en').length} missing`
			: 'EN · complete'
	);
});

test('publish gate: missing pt-BR fields are listed and the project stays off /projects @chromium', async ({
	page
}) => {
	await newProject(page);
	const doc = emptyDoc('project');
	doc.slug = `${TAG}-gate`;
	doc.period.start = '2024-01';
	doc.title.en = 'Gate keeper project';
	doc.pitch.en = 'Must not go live half translated.';
	doc.role.en = 'Engineer';
	doc.body.en = '## Context\n\nEnglish only.';

	await page.getByLabel('Slug', { exact: true }).fill(doc.slug);
	await page.getByLabel('Start', { exact: true }).fill(doc.period.start);
	await field(page, 'Title', 'EN').fill(doc.title.en);
	await field(page, 'Pitch', 'EN').fill(doc.pitch.en);
	await field(page, 'Role', 'EN').fill(doc.role.en);
	await field(page, 'Body', 'EN').fill(doc.body.en);
	await page.getByRole('button', { name: 'Publish', exact: true }).click();

	const missing = completeness('project', doc).missing;
	expect(missing.length).toBeGreaterThan(0);
	expect(missing.every((m) => m.locale === 'pt-BR')).toBe(true);
	const refusal = toast(page, 'Cannot publish');
	await expect(refusal).toBeVisible();
	for (const m of missing) await expect(refusal).toContainText(`${m.path} (pt-BR)`);
	await expect(page.getByTestId('entry-status')).toHaveText('Never published');

	await page.goto('/projects');
	await expect(page.getByRole('heading', { name: 'Edge DNS console' })).toBeVisible();
	await expect(page.getByText(doc.title.en)).toHaveCount(0);
});

test('working copy: a saved edit stays private until Publish @chromium', async ({
	page,
	context
}) => {
	const slug = `${TAG}-working-copy`;
	const { id, doc } = await publishedProject(slug);
	const edited = 'Working copy, second edition';

	await page.goto(`/admin/projects/${id}`, HYDRATED);
	await expect(page.getByTestId('entry-status')).toHaveText('Published');
	await field(page, 'Title', 'EN').fill(edited);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(toast(page, 'Draft saved')).toBeVisible();
	await expect(page.getByTestId('entry-status')).toHaveText('Unpublished changes');

	const visitor = await context.newPage();
	await visitor.goto(`/projects/${slug}`);
	await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(doc.title.en);

	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(toast(page, 'Published')).toBeVisible();
	await expect(page.getByTestId('entry-status')).toHaveText('Published');

	await visitor.reload();
	await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(edited);
});

test('diff discard: the diff lists exactly the changed paths; Discard restores published values @chromium', async ({
	page
}) => {
	const { id, doc } = await publishedProject(`${TAG}-diff`);

	await page.goto(`/admin/projects/${id}`, HYDRATED);
	await expect(page.getByText('No changes.')).toBeVisible();
	await field(page, 'Title', 'EN').fill('A different title');
	await field(page, 'Pitch', 'pt-BR').fill('Um pitch diferente.');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(toast(page, 'Draft saved')).toBeVisible();

	const listed = page.getByTestId('diff-paths').getByRole('listitem');
	await expect(listed).toHaveCount(2);
	expect((await listed.allTextContents()).sort()).toEqual(['pitch.pt-BR', 'title.en']);

	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	await expect(toast(page, 'Changes discarded')).toBeVisible();
	await expect(field(page, 'Title', 'EN')).toHaveValue(doc.title.en);
	await expect(field(page, 'Pitch', 'pt-BR')).toHaveValue(doc.pitch['pt-BR']);
	await expect(page.getByText('No changes.')).toBeVisible();
	await expect(page.getByTestId('entry-status')).toHaveText('Published');
	expect(await draftOf(id)).toEqual(doc);
});

test('live preview: the public ProjectPage follows the draft without saving, in either locale @chromium', async ({
	page
}) => {
	const { id, doc } = await publishedProject(`${TAG}-preview`);
	const mutations = recordMutations(page);

	await page.goto(`/admin/projects/${id}`, HYDRATED);
	const preview = page.getByTestId('preview');
	await expect(preview.getByRole('heading', { level: 1 })).toHaveText(doc.title.en);

	await field(page, 'Title', 'EN').fill('Typed, not saved');
	await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Typed, not saved');

	await page
		.getByRole('group', { name: 'Preview locale' })
		.getByRole('button', { name: 'pt-BR' })
		.click();
	await expect(preview.getByRole('heading', { level: 1 })).toHaveText(doc.title['pt-BR']);

	expect(mutations.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
	expect(await draftOf(id)).toEqual(doc);
});

test('profile: IANA time zone from the list and an avatar from the media picker; Mars/Base refused @chromium', async ({
	page
}) => {
	const [profile] = await sql<{ id: string; draft: DocByKind['profile'] }[]>`
		select id, draft from entry where kind = 'profile'`;
	const fileName = `${TAG}-avatar-${randomUUID().slice(0, 8)}.png`;
	const png = await sharp({
		create: { width: 64, height: 64, channels: 3, background: { r: 190, g: 242, b: 100 } }
	})
		.png()
		.toBuffer();

	await page.goto('/admin/profile', HYDRATED);
	const timezone = page.getByLabel('Time zone', { exact: true });
	await expect(timezone).toHaveValue(profile.draft.timezone);

	await timezone.fill('Mars/Base');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(toast(page, 'Not saved')).toContainText('timezone');
	const [afterRefusal] = await sql<{ draft: DocByKind['profile'] }[]>`
		select draft from entry where id = ${profile.id}`;
	expect(afterRefusal.draft.timezone).toBe(profile.draft.timezone);

	// Other e2e files may already have attached an avatar to the shared seeded profile.
	await page.getByRole('button', { name: /^(Choose|Change) avatar$/ }).click();
	const picker = page.getByRole('dialog');
	await picker.getByLabel('Upload image').setInputFiles({
		name: fileName,
		mimeType: 'image/png',
		buffer: png
	});
	await picker.getByRole('button', { name: `Choose ${fileName}` }).click();
	await expect(picker).toBeHidden();
	await field(page, 'Avatar alt text', 'EN').fill('Portrait');
	await field(page, 'Avatar alt text', 'pt-BR').fill('Retrato');

	const zone = 'Europe/Lisbon';
	await expect(page.locator(`#time-zones option[value="${zone}"]`)).toHaveCount(1);
	await timezone.fill(zone);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(toast(page, 'Draft saved')).toBeVisible();

	const [asset] = await sql<{ id: string }[]>`
		select id from media_asset where original_name = ${fileName}`;
	const [saved] = await sql<{ draft: DocByKind['profile'] }[]>`
		select draft from entry where id = ${profile.id}`;
	expect(saved.draft.timezone).toBe(zone);
	expect(saved.draft.avatar).toEqual({
		assetId: asset.id,
		alt: { en: 'Portrait', 'pt-BR': 'Retrato' }
	});

	await page.reload(HYDRATED);
	await expect(timezone).toHaveValue(zone);
	await expect(page.locator(`[data-path="avatar"] [data-asset-id="${asset.id}"]`)).toBeVisible();
});

test('dashboard: unread count, stale résumé per locale, unpublished changes, revalidate everything @chromium', async ({
	page
}) => {
	await sql`insert into contact_message (name, email, message, locale, ip_hash, read_at) values
		('Ana', ${`ana@${TAG}.invalid`}, 'Hello', 'en', 'h1', null),
		('Bruno', ${`bruno@${TAG}.invalid`}, 'Olá', 'pt-BR', 'h2', null),
		('Carla', ${`carla@${TAG}.invalid`}, 'Read already', 'en', 'h3', now())`;
	const [pdf] = await sql<{ id: string }[]>`
		insert into media_asset (kind, original_name) values ('pdf', ${`${TAG}-resume.pdf`}) returning id`;
	await sql`insert into resume_file (locale, asset_id, uploaded_at) values ('en', ${pdf.id}, '2000-01-01')
		on conflict (locale) do update set asset_id = excluded.asset_id, uploaded_at = excluded.uploaded_at`;
	await sql`delete from resume_file where locale = 'pt-BR'`;
	const [education] = await sql<{ id: string; draft: DocByKind['education'] }[]>`
		select id, draft from entry where kind = 'education' and published is not null limit 1`;
	await sql`update entry set draft = ${sql.json({ ...education.draft, institution: 'Changed institution' })}
		where id = ${education.id}`;
	const [{ unread }] = await sql<{ unread: number }[]>`
		select count(*)::int as unread from contact_message where read_at is null and archived_at is null`;
	expect(unread).toBeGreaterThanOrEqual(2);

	await page.goto('/admin', HYDRATED);
	await expect(page.getByTestId('unread-count')).toHaveText(String(unread));
	await expect(page.getByTestId('stale-resume-en')).toBeVisible();
	await expect(page.getByTestId('stale-resume-pt-BR')).toHaveCount(0);
	const changes = page.getByTestId('unpublished-changes');
	await expect(changes).toContainText('Design system (draft)');
	await expect(changes).toContainText('Changed institution');
	await expect(changes).not.toContainText('Edge DNS console');

	const call = page.waitForResponse(
		(response) => response.url().includes('/_app/remote/') && response.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Revalidate everything' }).click();
	expect((await call).ok()).toBe(true);
	await expect(toast(page, 'Every public page was revalidated')).toBeVisible();
});

test('translate draft: fills only that pt-BR input and saves nothing @chromium', async ({
	page
}) => {
	// The provider is faked at the browser boundary: the endpoint itself is covered by C105.
	const { id, doc } = await publishedProject(`${TAG}-translate`);
	const mutations = recordMutations(page);
	const translated = 'Título vindo da tradução';
	await page.route('**/api/admin/translate', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ text: translated })
		})
	);

	await page.goto(`/admin/projects/${id}`, HYDRATED);
	await page.getByRole('button', { name: 'Translate Title to pt-BR' }).click();

	await expect(field(page, 'Title', 'pt-BR')).toHaveValue(translated);
	await expect(field(page, 'Title', 'EN')).toHaveValue(doc.title.en);
	await expect(field(page, 'Pitch', 'pt-BR')).toHaveValue(doc.pitch['pt-BR']);
	await expect(field(page, 'Role', 'pt-BR')).toHaveValue(doc.role['pt-BR']);
	await expect(field(page, 'Body', 'pt-BR')).toHaveValue(doc.body['pt-BR']);

	expect(mutations.map((r) => new URL(r.url()).pathname)).toEqual(['/api/admin/translate']);
	expect(mutations[0].postDataJSON()).toEqual({ text: doc.title.en, kind: 'plain' });
	expect(await draftOf(id)).toEqual(doc);
});

test('reorder: moving a project persists position and /projects follows @chromium', async ({
	page
}) => {
	const before = await sql<{ id: string; title: string }[]>`
		select id, published->'title'->>'en' as title from entry
		where kind = 'project' and published is not null order by position, created_at`;
	expect(before.length).toBeGreaterThanOrEqual(2);
	const [first, second] = before;

	await page.goto('/admin/projects', HYDRATED);
	await page.getByRole('button', { name: `Move ${first.title} down` }).click();
	await expect(toast(page, 'Order saved')).toBeVisible();
	await expect(page.locator('[data-entry-id]').first()).toHaveAttribute('data-entry-id', second.id);

	const positions = await sql<{ id: string }[]>`
		select id from entry where kind = 'project' order by position, created_at`;
	expect(positions.findIndex((r) => r.id === second.id)).toBeLessThan(
		positions.findIndex((r) => r.id === first.id)
	);

	await page.goto('/projects');
	const headings = page.getByRole('heading', {
		name: new RegExp(`^(${first.title}|${second.title})$`)
	});
	await expect(headings).toHaveText([second.title, first.title]);
});

test('live preview profile: the public Hero follows the draft without saving, in either locale @chromium', async ({
	page
}) => {
	const [profile] = await sql<{ id: string; draft: DocByKind['profile'] }[]>`
		select id, draft from entry where kind = 'profile'`;
	const mutations = recordMutations(page);

	await page.goto('/admin/profile', HYDRATED);
	const headline = page.getByTestId('preview').locator('[data-hero-headline]');
	await expect(headline).toHaveText(profile.draft.headline.en);

	await field(page, 'Headline', 'EN').fill('Previewed headline, never saved');
	await expect(headline).toHaveText('Previewed headline, never saved');

	await page
		.getByRole('group', { name: 'Preview locale' })
		.getByRole('button', { name: 'pt-BR' })
		.click();
	await expect(headline).toHaveText(profile.draft.headline['pt-BR']);

	expect(mutations.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
	const [after] = await sql<{ draft: DocByKind['profile'] }[]>`
		select draft from entry where id = ${profile.id}`;
	expect(after.draft).toEqual(profile.draft);
});

test('live preview experience: the public ExperienceItem follows the draft without saving, in either locale @chromium', async ({
	page
}) => {
	const [experience] = await sql<{ id: string; draft: DocByKind['experience'] }[]>`
		select id, draft from entry where kind = 'experience' and draft->>'workMode' = 'remote' limit 1`;
	const mutations = recordMutations(page);

	await page.goto(`/admin/experiences/${experience.id}`, HYDRATED);
	const preview = page.getByTestId('preview');
	await expect(preview.getByRole('heading', { level: 3 })).toContainText(experience.draft.title.en);
	await expect(preview).toContainText('Remote');

	await field(page, 'Title', 'EN').fill('Previewed role, never saved');
	await expect(preview.getByRole('heading', { level: 3 })).toContainText(
		'Previewed role, never saved'
	);

	await page
		.getByRole('group', { name: 'Preview locale' })
		.getByRole('button', { name: 'pt-BR' })
		.click();
	await expect(preview.getByRole('heading', { level: 3 })).toContainText(
		experience.draft.title['pt-BR']
	);
	// UI copy inside the public component follows the preview locale too.
	await expect(preview).toContainText('Remoto');

	expect(mutations.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
	const [after] = await sql<{ draft: DocByKind['experience'] }[]>`
		select draft from entry where id = ${experience.id}`;
	expect(after.draft).toEqual(experience.draft);
});

test('live preview skills: the public résumé skills section follows the draft without saving @chromium', async ({
	page
}) => {
	const [group] = await sql<{ id: string; draft: DocByKind['skill_group'] }[]>`
		select id, draft from entry where kind = 'skill_group' order by position limit 1`;
	const mutations = recordMutations(page);

	await page.goto(`/admin/skills/${group.id}`, HYDRATED);
	const preview = page.getByTestId('preview');
	await expect(preview.getByRole('heading', { level: 3 })).toHaveText(group.draft.name.en);

	await field(page, 'Group name', 'EN').fill('Previewed group');
	await expect(preview.getByRole('heading', { level: 3 })).toHaveText('Previewed group');
	await page
		.getByRole('group', { name: 'Preview locale' })
		.getByRole('button', { name: 'pt-BR' })
		.click();
	await expect(preview.getByRole('heading', { level: 3 })).toHaveText(group.draft.name['pt-BR']);

	expect(mutations.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
});

test('testimonial: create, fill, preview and publish; the home page shows it @chromium', async ({
	page,
	context
}) => {
	await page.goto('/admin/testimonials', HYDRATED);
	await page.getByRole('button', { name: 'New testimonial' }).click();
	await page.waitForURL(/\/admin\/testimonials\/[0-9a-f-]{36}$/);
	const id = page.url().split('/').at(-1) ?? '';
	await expect(page.getByTestId('entry-status')).toHaveText('Never published');

	const doc: DocByKind['testimonial'] = {
		author: 'Marina Prado',
		authorTitle: { en: 'Product manager', 'pt-BR': 'Gerente de produto' },
		authorUrl: 'https://www.linkedin.com/in/marina-prado-e2e',
		relation: {
			en: 'Worked with Alex at Northwind',
			'pt-BR': 'Trabalhou com o Alex na Northwind'
		},
		quote: {
			en: 'He asked the question nobody else asked, and the release was better for it.',
			'pt-BR': 'Ele fez a pergunta que ninguém fez, e a entrega ficou melhor por isso.'
		},
		originalLocale: 'pt-BR',
		avatar: null,
		givenAt: '2025-06'
	};
	await page.getByLabel('Author', { exact: true }).fill(doc.author);
	await field(page, 'Author title', 'EN').fill(doc.authorTitle.en);
	await field(page, 'Author title', 'pt-BR').fill(doc.authorTitle['pt-BR']);
	await page.getByLabel('LinkedIn URL', { exact: true }).fill(doc.authorUrl ?? '');
	await field(page, 'Relation', 'EN').fill(doc.relation.en);
	await field(page, 'Relation', 'pt-BR').fill(doc.relation['pt-BR']);
	await field(page, 'Quote', 'EN').fill(doc.quote.en);
	await field(page, 'Quote', 'pt-BR').fill(doc.quote['pt-BR']);
	await page.getByLabel('Original language', { exact: true }).selectOption('pt-BR');
	await page.getByLabel('Given', { exact: true }).fill(doc.givenAt);
	await expect(page.getByTestId('badge-en')).toHaveText('EN · complete');
	await expect(page.getByTestId('badge-pt-BR')).toHaveText('pt-BR · complete');

	const preview = page.getByTestId('preview');
	await expect(preview.locator('blockquote')).toHaveText(doc.quote.en);
	await expect(preview).toContainText('Translated from Portuguese');

	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(toast(page, 'Published')).toBeVisible();
	await expect(page.getByTestId('entry-status')).toHaveText('Published');
	const [row] = await sql<{ published: DocByKind['testimonial'] | null }[]>`
		select published from entry where id = ${id}`;
	expect(row.published).toEqual(doc);

	await page.goto('/admin/testimonials', HYDRATED);
	await expect(page.getByRole('link', { name: doc.author })).toBeVisible();

	const visitor = await context.newPage();
	await visitor.goto('/');
	const tile = visitor.locator('section#testimonials [data-testimonial]').filter({
		hasText: doc.author
	});
	await expect(tile.locator('blockquote')).toHaveText(doc.quote.en);
	await expect(tile.getByRole('link', { name: `${doc.author} on LinkedIn` })).toHaveAttribute(
		'href',
		doc.authorUrl ?? ''
	);
	await visitor.goto('/pt');
	await expect(
		visitor.locator('section#testimonials [data-testimonial]').filter({ hasText: doc.author })
	).toContainText(doc.quote['pt-BR']);
});

test('linked projects: unpublishing an experience that published projects link is refused, naming them @chromium', async ({
	page
}) => {
	const [linked] = await sql<{ id: string; slug: string; experience_id: string }[]>`
		select p.slug, p.published->>'experienceId' as experience_id, p.id from entry p
		where p.kind = 'project' and p.published is not null and p.published->>'experienceId' is not null
		limit 1`;
	const slugs = await sql<{ slug: string }[]>`
		select slug from entry where kind = 'project' and published is not null
		and published->>'experienceId' = ${linked.experience_id}`;

	await page.goto(`/admin/experiences/${linked.experience_id}`, HYDRATED);
	await expect(page.getByTestId('entry-status')).toHaveText('Published');
	await page.getByRole('button', { name: 'Unpublish', exact: true }).click();

	const refusal = toast(page, 'Cannot unpublish');
	await expect(refusal).toBeVisible();
	for (const { slug } of slugs) await expect(refusal).toContainText(slug);
	await expect(page.getByTestId('entry-status')).toHaveText('Published');
	const [after] = await sql<{ published: unknown }[]>`
		select published from entry where id = ${linked.experience_id}`;
	expect(after.published).not.toBeNull();
});
