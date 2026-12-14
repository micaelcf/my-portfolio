import { createHash } from 'node:crypto';
import postgres from 'postgres';
import sharp from 'sharp';
import { expect, test } from '../e2e/fixtures.ts';

/**
 * Backoffice operations (C109–C112), signed in as the seeded owner. The seed has no media,
 * résumé, messages or integrations, so each test creates what it needs; rows are made unique
 * per run so the tests do not depend on each other's order. `DATABASE_URL` is `portfolio_e2e`
 * (playwright.config.ts sets it for the runner).
 */
test.use({ asOwner: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('playwright.config.ts must set DATABASE_URL');
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
test.afterAll(async () => {
	await sql.end();
});

const run = Date.now().toString(36);

/** A distinct solid-colour PNG (distinct bytes, so content hashing never dedupes two uploads). */
async function png(r: number, g: number, b: number): Promise<Buffer> {
	return sharp({ create: { width: 800, height: 600, channels: 3, background: { r, g, b } } })
		.png()
		.toBuffer();
}

test('media library: upload adds a thumbnail, deleting a referenced asset is refused naming the entry, an unreferenced one is removed @chromium', async ({
	page
}) => {
	const referencedName = `referenced-${run}.png`;
	const looseName = `loose-${run}.png`;
	await page.goto('/admin/media', { waitUntil: 'networkidle' });
	const picker = page.locator('input[type="file"]');
	const card = (name: string) =>
		page.getByRole('list', { name: 'Media' }).getByRole('listitem').filter({ hasText: name });

	await picker.setInputFiles({
		name: referencedName,
		mimeType: 'image/png',
		buffer: await png(200, 40, 40)
	});
	const thumb = card(referencedName).locator('img');
	await expect(thumb).toHaveAttribute('src', /^\/media\/[0-9a-f]{64}\.webp$/);
	await expect
		.poll(() => thumb.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)))
		.toBeGreaterThan(0);

	await picker.setInputFiles({
		name: looseName,
		mimeType: 'image/png',
		buffer: await png(40, 40, 200)
	});
	await expect(card(looseName).locator('img')).toHaveAttribute(
		'src',
		/^\/media\/[0-9a-f]{64}\.webp$/
	);

	// The unpublished seeded project's draft uses the first upload as its cover.
	const assetId = await card(referencedName).getAttribute('data-asset-id');
	const cover = { assetId, alt: { en: 'Cover', 'pt-BR': 'Capa' } };
	const updated = await sql`
		update entry set draft = jsonb_set(draft, '{cover}', ${sql.json(cover)}::jsonb)
		where kind = 'project' and draft->>'slug' = 'design-system' returning id`;
	expect(updated).toHaveLength(1);

	await card(referencedName)
		.getByRole('button', { name: `Delete ${referencedName}` })
		.click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
	await expect(card(referencedName).getByRole('alert')).toContainText(
		'used by project “Design system (draft)”'
	);
	await expect(thumb).toBeVisible();

	await card(looseName)
		.getByRole('button', { name: `Delete ${looseName}` })
		.click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
	await expect(card(looseName)).toHaveCount(0);

	await page.reload();
	await expect(card(referencedName)).toHaveCount(1);
	await expect(card(looseName)).toHaveCount(0);
	const [assets] = await sql`select count(*)::int as n from media_asset where id = ${assetId}`;
	expect(assets.n).toBe(1);
});

test('resume upload: a pt-BR PDF moves /pt/resume.pdf to the new hash; a 5 MiB file is refused before upload @chromium', async ({
	page,
	request
}) => {
	const pdf = Buffer.from(`%PDF-1.4\n% e2e ${run}\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n`);
	const hash = createHash('sha256').update(pdf).digest('hex');
	await page.goto('/admin/resume', { waitUntil: 'networkidle' });
	const pt = page.locator('section[data-locale="pt-BR"]');

	await pt.locator('input[type="file"]').setInputFiles({
		name: `resume-pt-${run}.pdf`,
		mimeType: 'application/pdf',
		buffer: pdf
	});
	await expect(pt.getByRole('link', { name: `resume-pt-${run}.pdf` })).toHaveAttribute(
		'href',
		`/media/${hash}.pdf`
	);
	const alias = await request.get('/pt/resume.pdf', { maxRedirects: 0 });
	expect(alias.status()).toBe(302);
	expect(alias.headers().location).toBe(`/media/${hash}.pdf`);

	const uploads: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('/api/admin/media')) uploads.push(r.method());
	});
	const big = Buffer.alloc(5 * 1024 * 1024, 0x20);
	big.write('%PDF-1.4\n');
	await pt.locator('input[type="file"]').setInputFiles({
		name: `too-big-${run}.pdf`,
		mimeType: 'application/pdf',
		buffer: big
	});
	await expect(pt.getByRole('alert')).toContainText(`too-big-${run}.pdf`);
	await expect(pt.getByRole('alert')).toContainText('limit');
	expect(uploads).toEqual([]);
	const after = await request.get('/pt/resume.pdf', { maxRedirects: 0 });
	expect(after.headers().location).toBe(`/media/${hash}.pdf`);
});

test('inbox: newest first, unread bold, "email not sent" badge, opening marks read, archive filter, confirmed delete', async ({
	page
}) => {
	const hour = 3_600_000;
	const now = Date.now();
	const insert = async (name: string, ageHours: number, read: boolean, notified: boolean) => {
		const [row] = await sql`
			insert into contact_message (name, email, message, locale, ip_hash, notified, read_at, created_at)
			values (${name}, 'visitor@example.com', ${`Hello from ${name}, this is the message body.`},
				'en', ${`e2e-${run}`}, ${notified}, ${read ? new Date(now - hour) : null},
				${new Date(now - ageHours * hour)})
			returning id`;
		return { name, id: String(row.id) };
	};
	const oldest = await insert(`Oldest ${run}`, 3, true, true);
	const middle = await insert(`Middle ${run}`, 2, false, false);
	const newest = await insert(`Newest ${run}`, 1, false, true);
	const row = (m: { id: string }) => page.locator(`li[data-message-id="${m.id}"]`);
	const backToInbox = () => page.getByRole('link', { name: 'Back to inbox' }).click();

	await page.goto('/admin/inbox', { waitUntil: 'networkidle' });
	const mine = (await page.locator('li[data-message-id]').allTextContents()).filter((t) =>
		t.includes(run)
	);
	expect(mine.map((t) => /(Oldest|Middle|Newest)/.exec(t)?.[1])).toEqual([
		'Newest',
		'Middle',
		'Oldest'
	]);
	await expect(row(newest).getByRole('link')).toHaveCSS('font-weight', '700');
	await expect(row(middle).getByRole('link')).toHaveCSS('font-weight', '700');
	await expect(row(oldest).getByRole('link')).toHaveCSS('font-weight', '400');
	await expect(row(middle)).toContainText('email not sent');
	await expect(row(newest)).not.toContainText('email not sent');
	await expect(row(oldest)).not.toContainText('email not sent');

	// Opening marks it read.
	const markedRead = page.waitForResponse((r) => r.url().includes('/markRead'));
	await row(middle).getByRole('link').click();
	await expect(page.getByRole('heading', { name: middle.name })).toBeVisible();
	await expect(page.getByText(`Hello from ${middle.name}`)).toBeVisible();
	expect((await markedRead).ok()).toBe(true);
	await backToInbox();
	await expect(row(middle).getByRole('link')).toHaveCSS('font-weight', '400');

	// Archive hides it from the default list and shows it under Archived.
	await row(newest).getByRole('link').click();
	await page.getByRole('button', { name: 'Archive', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Unarchive' })).toBeVisible();
	await backToInbox();
	await expect(row(middle)).toHaveCount(1);
	await expect(row(newest)).toHaveCount(0);
	await page.getByRole('button', { name: 'Archived' }).click();
	await expect(row(newest)).toHaveCount(1);
	await expect(row(middle)).toHaveCount(0);
	await page.getByRole('button', { name: 'Inbox', exact: true }).click();

	// Delete asks for confirmation, then removes the row.
	await row(oldest).getByRole('link').click();
	await page.getByRole('button', { name: 'Delete' }).click();
	const confirm = page.getByRole('alertdialog');
	await expect(confirm).toContainText('Delete this message?');
	const [pending] =
		await sql`select count(*)::int as n from contact_message where id = ${oldest.id}`;
	expect(pending.n).toBe(1);
	await confirm.getByRole('button', { name: 'Delete' }).click();
	await expect(page).toHaveURL(/\/admin\/inbox$/);
	await expect(row(middle)).toHaveCount(1);
	await expect(row(oldest)).toHaveCount(0);
	const [gone] = await sql`select count(*)::int as n from contact_message where id = ${oldest.id}`;
	expect(gone.n).toBe(0);
});

test('integrations: shows ••••last4 and never the key, a blank key keeps the stored one, Test connection shows { ok, status } @chromium', async ({
	page
}) => {
	const key = `sk-e2e-${run}-0123456789-WXYZ`;
	const bodies: Promise<string>[] = [];
	page.on('response', (r) => {
		const url = r.url();
		if (url.includes('/_app/remote/') || url.includes('__data.json') || url.includes('/admin/')) {
			bodies.push(r.text().catch(() => ''));
		}
	});

	await page.goto('/admin/integrations', { waitUntil: 'networkidle' });
	const openai = page.locator('section', { has: page.getByRole('heading', { name: /OpenAI/ }) });
	// Unreachable https endpoint: the real server path runs without touching any provider.
	await openai.getByLabel('Base URL').fill('https://127.0.0.1:9/v1');
	await openai.getByLabel('Model').fill('gpt-e2e');
	await openai.getByLabel('API key').fill(key);
	await openai.getByRole('button', { name: 'Save' }).click();
	await expect(openai.getByTestId('key-status')).toContainText('••••WXYZ');
	await expect(openai.getByLabel('API key')).toHaveValue('');

	const html = await (await page.request.get('/admin/integrations')).text();
	expect(html).toContain('••••WXYZ');
	expect(html).not.toContain(key);
	expect(await page.content()).not.toContain(key);

	// Saving without a new key keeps the stored ciphertext.
	const [before] = await sql`select secret_ciphertext from integration where kind = 'openai'`;
	await openai.getByLabel('Model').fill('gpt-e2e-2');
	await openai.getByRole('button', { name: 'Save' }).click();
	await expect
		.poll(async () => {
			const [row] = await sql<{ config: Record<string, string> }[]>`
				select config from integration where kind = 'openai'`;
			return row.config;
		})
		.toMatchObject({ model: 'gpt-e2e-2' });
	const [after] = await sql`select secret_ciphertext from integration where kind = 'openai'`;
	expect(after.secret_ciphertext).toBe(before.secret_ciphertext);
	await expect(openai.getByTestId('key-status')).toContainText('••••WXYZ');

	// Real call: the endpoint refuses the connection, reduced to { ok: false, status: 0 }.
	await openai.getByRole('button', { name: 'Test connection' }).click();
	await expect(openai.getByRole('status')).toHaveText(/Failed\s+·\s+status 0/);

	// Faked provider success: the remote command's reply is replaced with { ok: true, status: 200 }
	// in SvelteKit's wire format (`devalue` of `{ _: result }`).
	await page.route('**/_app/remote/*/testConnection', (route) =>
		route.fulfill({
			contentType: 'application/json',
			body: JSON.stringify({ type: 'result', data: '[{"_":1},{"ok":2,"status":3},true,200]' })
		})
	);
	await openai.getByRole('button', { name: 'Test connection' }).click();
	await expect(openai.getByRole('status')).toHaveText(/Connected\s+·\s+status 200/);

	for (const body of await Promise.all(bodies)) expect(body).not.toContain(key);
});
