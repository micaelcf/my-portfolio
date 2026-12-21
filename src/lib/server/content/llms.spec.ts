import { describe, expect, it } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { llmsFullTxt, llmsTxt, type LlmsContent } from './llms.ts';

const ORIGIN = 'https://example.test';

const profile = fixtureDoc('profile');
const experience = { ...fixtureDoc('experience'), period: { start: '2024-03', end: null } };
const open = fixtureDoc('project');
const confidential = {
	...fixtureDoc('project'),
	slug: 'billing',
	visibility: 'confidential' as const,
	links: { live: null, repo: null },
	anonymizedCompany: { en: 'A DNS-security SaaS', 'pt-BR': 'Um SaaS de segurança DNS' },
	body: { en: '```chart Caption\nA | 1\n```', 'pt-BR': 'Corpo.' }
};
const content: LlmsContent = {
	profile,
	experiences: [experience],
	projects: [
		{ doc: open, experience: null, publishedAt: new Date('2026-10-01T00:00:00Z') },
		{ doc: confidential, experience: null, publishedAt: null }
	],
	resumeLocales: ['en']
};

const sections = (text: string) => [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);

describe('llmsTxt', () => {
	const text = llmsTxt(content, ORIGIN);

	it('follows llmstxt.org: H1 name, headline blockquote, summary, then link sections', () => {
		const [h1, quote, summary] = text.split('\n\n');
		expect(h1).toBe(`# ${profile.name}`);
		expect(quote).toBe(`> ${profile.headline.en}`);
		expect(summary).toContain(`Currently ${experience.title.en} at ${experience.company}.`);
		expect(summary).toContain('2 case studies');
		expect(sections(text)).toEqual([
			'Pages',
			'Case studies',
			'Contact',
			'Em português (pt-BR)',
			'Optional'
		]);
		expect(text.endsWith('\n')).toBe(true);
	});

	it('links each case study to its Markdown twin with its pitch, in display order', () => {
		const lines = text.split('\n').filter((l) => l.includes('/projects/') && l.includes('.md)'));
		expect(lines).toHaveLength(4);
		expect(lines[0].startsWith(`- [${open.title.en}](${ORIGIN}/projects/${open.slug}.md): `)).toBe(
			true
		);
		expect(lines[0]).toContain(open.pitch.en);
		expect(lines[0]).toContain(`Source: ${open.links.repo}`);
		expect(lines[1]).toContain(`(${ORIGIN}/projects/billing.md)`);
		expect(lines[1]).toContain('Company: A DNS-security SaaS. Period: ');
		expect(lines[1]).toContain('Confidential.');
		expect(lines[1]).not.toContain('Source:');
		expect(lines[2]).toContain(`(${ORIGIN}/pt/projects/${open.slug}.md): ${open.pitch['pt-BR']}`);
		expect(lines[3]).toContain('Empresa: Um SaaS de segurança DNS.');
		expect(lines[3]).toContain('Confidencial.');
	});

	it('lists a résumé PDF only for the locales that have one', () => {
		expect(text).toContain(`(${ORIGIN}/resume.pdf)`);
		expect(text).not.toContain('/pt/resume.pdf');
		const both = llmsTxt({ ...content, resumeLocales: ['en', 'pt-BR'] }, ORIGIN);
		expect(both).toContain(`(${ORIGIN}/pt/resume.pdf)`);
	});

	it('points at the full text and the sitemap', () => {
		expect(text).toContain(`(${ORIGIN}/llms-full.txt)`);
		expect(text).toContain(`(${ORIGIN}/sitemap.xml)`);
	});
});

describe('llmsFullTxt', () => {
	it('concatenates every English twin under one H1, with titles and canonical URLs', () => {
		const text = llmsFullTxt(profile, content.projects, ORIGIN);
		expect(text.startsWith(`# ${profile.name}: case studies\n`)).toBe(true);
		const parts = text.split('\n\n---\n\n');
		expect(parts).toHaveLength(3);
		expect(text.match(/^# /gm)).toHaveLength(1);
		expect(parts[1].startsWith(`## ${open.title.en}\n`)).toBe(true);
		expect(parts[1]).toContain(`- Canonical: ${ORIGIN}/projects/${open.slug}\n`);
		expect(parts[2]).toContain(`- Canonical: ${ORIGIN}/projects/billing\n`);
		expect(parts[2]).toContain('| A | 1 |');
		expect(text).not.toContain('Corpo.');
	});
});
