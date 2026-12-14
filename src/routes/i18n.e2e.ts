import { expect, test } from '../e2e/fixtures.ts';

const MARKER = { en: 'Something good is on the way.', pt: 'Algo bom está a caminho.' };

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

test('concurrent requests never mix locales', async ({ request }) => {
	const paths = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? '/' : '/pt'));
	const bodies = await Promise.all(paths.map(async (path) => (await request.get(path)).text()));
	bodies.forEach((body, i) => {
		const [own, other] = paths[i] === '/' ? [MARKER.en, MARKER.pt] : [MARKER.pt, MARKER.en];
		expect(body).toContain(own);
		expect(body).not.toContain(other);
	});
});
