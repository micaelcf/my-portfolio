import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import type { DiscoveryProject } from '#lib/server/content/discovery.ts';
import { GET } from './+server.ts';

const h = vi.hoisted(() => ({ projects: [] as DiscoveryProject[] }));
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
vi.mock('#lib/server/content/discovery.ts', () => ({
	discoveryProjects: (slug?: string) =>
		Promise.resolve(h.projects.filter((p) => slug === undefined || p.doc.slug === slug))
}));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/content/public.ts', async () => {
	const { fixtureDoc } = await import('#lib/content/__fixtures__/docs.ts');
	return { publishedProfile: () => Promise.resolve(fixtureDoc('profile')) };
});

const doc = {
	...fixtureDoc('project'),
	body: {
		en: '```chart Lower is better\nOld | 3.89 | bad\nNew | 0.09 | accent\n```\n\n```diagram The flow\n<svg viewBox="0 0 1 1"><rect x="0" y="0" width="1" height="1"/></svg>\n```',
		'pt-BR': 'Corpo em português.'
	}
};

beforeEach(() => {
	h.projects = [{ doc, experience: null, publishedAt: new Date('2026-11-02T10:00:00Z') }];
});

type Event = Parameters<typeof GET>[0];
const get = (slug: string, lang?: string) =>
	GET({ params: { slug, lang } } as unknown as Event) as Promise<Response>;

async function status(promise: Promise<Response>): Promise<number> {
	try {
		return (await promise).status;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

describe('GET /[[lang]]/projects/[slug].md', () => {
	it('serves the case study as Markdown, canonical to its HTML page', async () => {
		const res = await get(doc.slug);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
		expect(res.headers.get('link')).toBe(
			`<https://example.test/projects/${doc.slug}>; rel="canonical"`
		);
		expect(res.headers.get('last-modified')).toBe('Mon, 02 Nov 2026 10:00:00 GMT');
		expect(res.headers.has('x-robots-tag')).toBe(false);
		const md = await res.text();
		expect(md.startsWith(`# ${doc.title.en}\n`)).toBe(true);
		expect(md).toContain('| Old | 3.89 |');
		expect(md).toContain('*The flow*');
		expect(md).not.toContain('<svg');
	});

	it('serves the pt-BR twin under /pt', async () => {
		const res = await get(doc.slug, 'pt');
		expect(res.headers.get('link')).toBe(
			`<https://example.test/pt/projects/${doc.slug}>; rel="canonical"`
		);
		expect(await res.text()).toContain('Corpo em português.');
	});

	it('404s for an unknown or unpublished slug', async () => {
		expect(await status(get('nope'))).toBe(404);
		h.projects = [];
		expect(await status(get(doc.slug, 'pt'))).toBe(404);
	});
});
