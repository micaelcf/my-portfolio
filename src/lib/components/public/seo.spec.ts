import { describe, expect, it } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import {
	toHomeVM,
	toProjectPageVM,
	type MediaResolver,
	type ResolvedMedia
} from '#lib/content/view-models.ts';
import {
	caseStudyJsonLd,
	homeJsonLd,
	projectsJsonLd,
	resumeJsonLd,
	scriptJson,
	type JsonLd
} from './seo.ts';

const ORIGIN = 'https://example.com';
const resolved: ResolvedMedia = {
	srcset: { avif: '', webp: '/media/aa.webp 640w' },
	fallback: '/media/aa.webp',
	width: 800,
	height: 600
};
const media: MediaResolver = () => resolved;

function home(locale: 'en' | 'pt-BR' = 'en') {
	return toHomeVM(
		{
			profile: fixtureDoc('profile'),
			experiences: [fixtureDoc('experience')], // current role
			featured: [],
			skills: [
				fixtureDoc('skill_group'), // Svelte, TypeScript, CSS
				{
					name: { en: 'Back-end', 'pt-BR': 'Back-end' },
					skills: ['Go', 'TypeScript', 'PostgreSQL']
				}
			],
			testimonials: [],
			education: [fixtureDoc('education')],
			resumeLocales: [],
			publishedProjectCount: 0
		},
		locale,
		media
	);
}

const nodes = (ld: JsonLd) => ld['@graph'] as JsonLd[];
const node = (ld: JsonLd, type: string) => nodes(ld).find((n) => n['@type'] === type);
const page = (url: string, locale: 'en' | 'pt-BR' = 'en') => ({
	url,
	name: 'Page title',
	locale,
	origin: ORIGIN,
	image: '/media/og.png'
});

/** Every `{ '@id' }` reference anywhere in the graph. */
function references(value: unknown, out: string[] = []): string[] {
	if (Array.isArray(value)) for (const item of value) references(item, out);
	else if (value && typeof value === 'object') {
		const entries = Object.entries(value);
		if (entries.length === 1 && entries[0][0] === '@id') out.push(entries[0][1] as string);
		for (const [, child] of entries) references(child, out);
	}
	return out;
}

describe('JSON-LD graph', () => {
	it('home: WebSite, Person and ProfilePage share stable ids, in either locale', () => {
		const en = homeJsonLd(home('en'), page(`${ORIGIN}/`));
		const pt = homeJsonLd(home('pt-BR'), page(`${ORIGIN}/pt`, 'pt-BR'));
		expect(en['@context']).toBe('https://schema.org');
		expect(nodes(en).map((n) => n['@type'])).toEqual(['WebSite', 'Person', 'ProfilePage']);

		const person = node(en, 'Person')!;
		expect(person).toMatchObject({
			'@id': `${ORIGIN}/#person`,
			name: 'Alex Rivera',
			alternateName: 'Micael Fernandes',
			jobTitle: 'Senior software engineer',
			worksFor: { '@type': 'Organization', name: 'Acme Cloud' },
			image: `${ORIGIN}/media/aa.webp`,
			url: `${ORIGIN}/`
		});
		// The headline, not the bio; the job title is the current role, not the headline.
		expect(person.description).toBe(home().profile.headline);
		expect(person.alumniOf).toEqual([
			{ '@type': 'CollegeOrUniversity', name: fixtureDoc('education').institution }
		]);
		// Skills from every group, in order, each once.
		expect(person.knowsAbout).toEqual(['Svelte', 'TypeScript', 'CSS', 'Go', 'PostgreSQL']);
		expect(person.sameAs).toEqual([
			fixtureDoc('profile').githubUrl,
			fixtureDoc('profile').linkedinUrl
		]);
		expect(node(pt, 'Person')!['@id']).toBe(person['@id']);
		expect(node(pt, 'Person')!.jobTitle).toBe('Engenheiro de software sênior');

		expect(node(en, 'WebSite')).toMatchObject({ '@id': `${ORIGIN}/#website`, name: 'Alex Rivera' });
		expect(node(en, 'ProfilePage')).toMatchObject({
			'@id': `${ORIGIN}/#webpage`,
			mainEntity: { '@id': `${ORIGIN}/#person` },
			inLanguage: 'en'
		});
	});

	it('a person without a current role or education states neither', () => {
		const vm = { ...home(), now: null, education: [] };
		const person = node(homeJsonLd(vm, page(`${ORIGIN}/`)), 'Person')!;
		expect(person).not.toHaveProperty('jobTitle');
		expect(person).not.toHaveProperty('worksFor');
		expect(person).not.toHaveProperty('alumniOf');
	});

	it('résumé: ProfilePage of the Person, with a breadcrumb of the given labels', () => {
		const url = `${ORIGIN}/pt/resume`;
		const ld = resumeJsonLd(home('pt-BR'), page(url, 'pt-BR'), [
			{ name: 'Início', url: `${ORIGIN}/pt` },
			{ name: 'Currículo', url }
		]);
		expect(node(ld, 'ProfilePage')).toMatchObject({
			mainEntity: { '@id': `${ORIGIN}/#person` },
			breadcrumb: { '@id': `${url}#breadcrumb` }
		});
		expect(node(ld, 'BreadcrumbList')).toEqual({
			'@type': 'BreadcrumbList',
			'@id': `${url}#breadcrumb`,
			itemListElement: [
				{ '@type': 'ListItem', position: 1, name: 'Início', item: `${ORIGIN}/pt` },
				{ '@type': 'ListItem', position: 2, name: 'Currículo', item: url }
			]
		});
	});

	it('/projects: a CollectionPage listing the case studies in order', () => {
		const url = `${ORIGIN}/projects`;
		const ld = projectsJsonLd(
			'Alex Rivera',
			'Case studies.',
			[
				{ name: 'One', url: `${url}/one` },
				{ name: 'Two', url: `${url}/two` }
			],
			page(url),
			[{ name: 'Home', url: `${ORIGIN}/` }]
		);
		expect(node(ld, 'CollectionPage')).toMatchObject({
			mainEntity: { '@id': `${url}#list` },
			author: { '@id': `${ORIGIN}/#person`, name: 'Alex Rivera' }
		});
		expect(node(ld, 'ItemList')).toMatchObject({
			numberOfItems: 2,
			itemListElement: [
				{ position: 1, name: 'One', url: `${url}/one` },
				{ position: 2, name: 'Two', url: `${url}/two` }
			]
		});
	});

	it('case study: Article by the Person, dated by its last publish, with its source code', () => {
		const url = `${ORIGIN}/projects/edge-dns-console`;
		const doc = fixtureDoc('project'); // public repo, period 2023-03/2024-06
		const vm = toProjectPageVM(doc, 'en', media, null, undefined, new Date('2026-12-01T00:00:00Z'));
		const ld = caseStudyJsonLd(vm, 'Alex Rivera', page(url), [
			{ name: 'Home', url: `${ORIGIN}/` },
			{ name: 'Projects', url: `${ORIGIN}/projects` },
			{ name: vm.title, url }
		]);
		const article = node(ld, 'Article')!;
		expect(article).toMatchObject({
			'@id': `${url}#article`,
			headline: 'Edge DNS console',
			description: doc.pitch.en, // no meta description: the pitch, as the meta tag
			inLanguage: 'en',
			author: { '@id': `${ORIGIN}/#person`, name: 'Alex Rivera' },
			publisher: { '@id': `${ORIGIN}/#person` },
			image: [`${ORIGIN}/media/og.png`],
			keywords: doc.stack,
			temporalCoverage: '2023-03/2024-06',
			dateModified: '2026-12-01T00:00:00.000Z',
			about: { '@id': `${url}#source` }
		});
		expect(article).not.toHaveProperty('datePublished');
		expect(node(ld, 'SoftwareSourceCode')).toMatchObject({
			'@id': `${url}#source`,
			codeRepository: doc.links.repo
		});

		// Every reference resolves in the page graph but the Person, whose full node is on home and
		// the résumé (the author reference names it).
		const ids = new Set(nodes(ld).map((n) => n['@id']));
		const dangling = references(ld).filter((id) => !ids.has(id));
		expect(new Set(dangling)).toEqual(new Set([`${ORIGIN}/#person`]));
	});

	it('case study: ongoing, confidential and unpublished work leaves out what it lacks', () => {
		const doc = fixtureDoc('project');
		doc.visibility = 'confidential';
		doc.period = { start: '2025-01', end: null };
		const vm = toProjectPageVM(doc, 'en', media, null);
		const ld = caseStudyJsonLd(vm, 'Alex Rivera', { ...page(`${ORIGIN}/x`), image: null }, []);
		const article = node(ld, 'Article')!;
		expect(article.temporalCoverage).toBe('2025-01/..');
		expect(article).not.toHaveProperty('dateModified');
		expect(article).not.toHaveProperty('about');
		expect(article.image).toEqual([`${ORIGIN}/media/aa.webp`]); // the cover without an OG card
		expect(node(ld, 'SoftwareSourceCode')).toBeUndefined();
	});

	it('scriptJson never lets markup close the script element', () => {
		const text = scriptJson({ name: '</script><b>&' });
		expect(text).not.toMatch(/[<>&]/);
		expect(JSON.parse(text)).toEqual({ name: '</script><b>&' });
	});
	it('every page carries the WebSite node its isPartOf points at', () => {
		const resume = resumeJsonLd(home(), page(`${ORIGIN}/resume`), []);
		const projects = projectsJsonLd(
			'Alex Rivera',
			'Case studies.',
			[],
			page(`${ORIGIN}/projects`),
			[]
		);
		const vm = toProjectPageVM(fixtureDoc('project'), 'en', media, null);
		const study = caseStudyJsonLd(vm, 'Alex Rivera', page(`${ORIGIN}/projects/x`), []);
		for (const ld of [resume, projects, study]) {
			expect(node(ld, 'WebSite')).toEqual({
				'@type': 'WebSite',
				'@id': `${ORIGIN}/#website`,
				url: `${ORIGIN}/`,
				name: 'Alex Rivera'
			});
		}
		// Only home states the site-name details.
		expect(node(homeJsonLd(home(), page(`${ORIGIN}/`)), 'WebSite')).toHaveProperty('alternateName');
	});

	it('case study: the Article description is the meta description when one is set', () => {
		const doc = { ...fixtureDoc('project'), metaDescription: { en: 'Meta.', 'pt-BR': 'Meta pt.' } };
		const vm = toProjectPageVM(doc, 'pt-BR', media, null);
		const ld = caseStudyJsonLd(vm, 'Alex Rivera', page(`${ORIGIN}/pt/projects/x`, 'pt-BR'), []);
		expect(node(ld, 'Article')!.description).toBe('Meta pt.');
	});
});
