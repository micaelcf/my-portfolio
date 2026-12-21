import { describe, expect, it } from 'vite-plus/test';
import type { ExperienceDoc } from '#lib/content/docs.ts';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { renderMarkdown } from '#lib/content/markdown.ts';
import {
	organizationOf,
	relatedCaseStudies,
	toHomeVM,
	toProjectCardVM,
	toProjectPageVM,
	toResumeVM,
	toTestimonialVM,
	type CaseStudyRef,
	type HomeInput,
	type MediaResolver,
	type ResolvedMedia
} from './view-models.ts';

const resolved: ResolvedMedia = {
	srcset: { avif: '/media/aa.avif 640w', webp: '/media/aa.webp 640w' },
	fallback: '/media/aa.webp',
	width: 800,
	height: 600
};
const media: MediaResolver = () => resolved;

function experience(company: string, start: string, end: string | null): ExperienceDoc {
	const doc = fixtureDoc('experience');
	return {
		...doc,
		company,
		title: { en: `${company} engineer`, 'pt-BR': `Engenheiro na ${company}` },
		period: { start, end }
	};
}

function homeInput(experiences: ExperienceDoc[]): HomeInput {
	return {
		profile: fixtureDoc('profile'),
		experiences,
		featured: [fixtureDoc('project')],
		skills: [fixtureDoc('skill_group')],
		testimonials: [],
		resumeLocales: ['en'],
		publishedProjectCount: 1
	};
}

describe('toHomeVM', () => {
	it('now is the current experience with the latest start', () => {
		const input = homeInput([
			experience('Old', '2015-01', '2018-12'),
			experience('Side', '2019-01', null),
			experience('Main', '2022-04', null),
			experience('Gap', '2023-01', '2023-06')
		]);
		expect(toHomeVM(input, 'en', media).now).toEqual({ role: 'Main engineer', company: 'Main' });
		expect(toHomeVM(input, 'pt-BR', media).now).toEqual({
			role: 'Engenheiro na Main',
			company: 'Main'
		});
	});

	it('now is null when every experience has ended', () => {
		const input = homeInput([
			experience('Old', '2015-01', '2018-12'),
			experience('Gap', '2023-01', '2023-06')
		]);
		expect(toHomeVM(input, 'en', media).now).toBeNull();
	});

	it('no avatar maps to a null portrait', () => {
		const input = homeInput([]);
		input.profile.avatar = null;
		expect(toHomeVM(input, 'en', media).profile.portrait).toBeNull();

		const withAvatar = homeInput([]);
		expect(toHomeVM(withAvatar, 'en', media).profile.portrait).toEqual(resolved);
	});
});

describe('home stats', () => {
	it('ships the earliest experience start, wherever it sits in the list', () => {
		const since = (experiences: ExperienceDoc[]) =>
			toHomeVM(homeInput(experiences), 'en', media).stats.since;

		// Lists are position-ordered, not chronological.
		expect(
			since([experience('Now', '2024-01', null), experience('First', '2020-12', '2022-01')])
		).toBe('2020-12');
		expect(since([experience('First', '2021-01', null)])).toBe('2021-01');
		expect(since([])).toBeNull();
	});

	it('counts distinct organizations: units of one organization count once', () => {
		const input = homeInput([
			experience('Acme', '2018-01', '2019-01'),
			experience('GEDAE, UFPA', '2019-02', '2020-01'),
			experience('Acme', '2021-01', null),
			experience('CTIC-CSIRT, UFPA', '2017-02', '2017-12'),
			experience('Proex,  ufpa ', '2016-02', '2016-12'),
			experience('Initech', '2020-02', '2020-12'),
			experience('Acme, Inc.', '2015-01', '2015-12')
		]);
		expect(toHomeVM(input, 'en', media).stats.companies).toBe(3);
		expect(toHomeVM(homeInput([]), 'en', media).stats.companies).toBe(0);
	});

	it('a legal suffix after a comma is part of the name, not the organization', () => {
		expect(organizationOf('Acme, Inc.')).toBe('acme');
		expect(organizationOf('Globex, LLC')).toBe('globex');
		expect(organizationOf('Tech Ltda')).toBe('tech ltda');
		expect(organizationOf('Lab, Empresa S.A.')).toBe('empresa s.a.');
		expect(organizationOf('Lab, Empresa, S.A.')).toBe('empresa');
		expect(organizationOf('Unit, Acme Corp, GmbH')).toBe('acme corp');
		expect(organizationOf('GEDAE, UFPA')).toBe('ufpa');
	});

	it('counts every published project, not only the featured ones', () => {
		const input = { ...homeInput([]), publishedProjectCount: 11 };
		const vm = toHomeVM(input, 'pt-BR', media);
		expect(vm.featuredProjects).toHaveLength(1);
		expect(vm.stats.caseStudies).toBe(11);
	});
});

describe('testimonial view models', () => {
	it('marks the translated locale and keeps the original unmarked', () => {
		const input = homeInput([]);
		input.testimonials = [fixtureDoc('testimonial')]; // originalLocale: 'pt-BR'
		const [en] = toHomeVM(input, 'en', media).testimonials;
		const [pt] = toHomeVM(input, 'pt-BR', media).testimonials;
		expect(en.translatedFrom).toBe('pt-BR');
		expect(en.title).toBe('Engineering manager');
		expect(en.relation).toBe('Worked with Alex at Acme Cloud');
		expect(pt.translatedFrom).toBeNull();
		expect(pt.title).toBe('Gerente de engenharia');
		expect(pt.avatar).toEqual({ ...resolved, alt: 'Retrato de Jordan Lee' });
	});

	it('splits the quote into paragraphs at blank lines', () => {
		const doc = fixtureDoc('testimonial');
		doc.quote.en = 'First thought,\nsame paragraph.\n\n  Second one.  \n \n\nThird.\n';
		expect(toTestimonialVM(doc, 'en', media).quote).toEqual([
			'First thought,\nsame paragraph.',
			'Second one.',
			'Third.'
		]);
	});

	it('no avatar maps to null (the monogram)', () => {
		const doc = fixtureDoc('testimonial');
		doc.avatar = null;
		expect(toTestimonialVM(doc, 'en', media).avatar).toBeNull();
	});
});

describe('project view models', () => {
	const company = experience('Acme', '2020-01', null);

	it('confidential projects have no links and show the anonymized company', () => {
		const doc = fixtureDoc('project');
		doc.visibility = 'confidential';
		doc.links = { live: 'https://example.com/live', repo: 'https://github.com/example/repo' };
		doc.anonymizedCompany = { en: 'A Brazilian fintech', 'pt-BR': 'Uma fintech brasileira' };

		const card = toProjectCardVM(doc, 'pt-BR', media, company);
		expect(card.links).toEqual({ live: null, repo: null });
		expect(card.company).toBe('Uma fintech brasileira');
		expect(card.confidential).toBe(true);

		const page = toProjectPageVM(doc, 'en', media, company);
		expect(page.links).toEqual({ live: null, repo: null });
		expect(page.company).toBe('A Brazilian fintech');
	});

	it('confidential projects without an anonymized company keep the experience company', () => {
		const doc = fixtureDoc('project');
		doc.visibility = 'confidential';
		doc.links = { live: null, repo: null };
		expect(toProjectCardVM(doc, 'en', media, company).company).toBe('Acme');
	});

	it('public (non-confidential) projects keep links and the experience company', () => {
		const doc = fixtureDoc('project');
		const card = toProjectCardVM(doc, 'en', media, company);
		expect(card.links).toEqual(doc.links);
		expect(card.company).toBe('Acme');
	});

	it('body images get lazy loading, and a picture when the hash resolves', () => {
		const doc = fixtureDoc('project');
		doc.body.en =
			'![One](/media/abc123.webp)\n\n![Two](/media/def456.webp)\n\n`<img src="/media/abc123.webp">`';
		const plain = renderMarkdown(doc.body.en, 'en');

		const page = toProjectPageVM(doc, 'en', media, null, (hash) =>
			hash === 'abc123' ? resolved : null
		);

		expect(page.bodyHtml).toContain(
			'<picture><source type="image/avif" srcset="/media/aa.avif 640w"'
		);
		expect(page.bodyHtml).toContain('<source type="image/webp" srcset="/media/aa.webp 640w"');
		expect(page.bodyHtml).toContain(
			'<img src="/media/abc123.webp" alt="One" width="800" height="600" loading="lazy" decoding="async"></picture>'
		);
		expect(page.bodyHtml).toContain(
			'<img src="/media/def456.webp" alt="Two" loading="lazy" decoding="async">'
		);
		expect(page.bodyHtml.match(/<picture>/g)).toHaveLength(1);
		// Inline code stays escaped text, and the renderer's own output is untouched.
		expect(page.bodyHtml).toContain('&#x3C;img src="/media/abc123.webp">');
		expect(renderMarkdown(doc.body.en, 'en')).toBe(plain);
		expect(plain).not.toContain('loading=');
	});

	it('formats periods with the locale', () => {
		const doc = fixtureDoc('project');
		doc.period = { start: '2023-03', end: null };
		const en = toProjectCardVM(doc, 'en', media).period;
		expect(en.start.iso).toBe('2023-03');
		expect(en.start.label).toBe(
			new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
				Date.UTC(2023, 2, 1)
			)
		);
		expect(en.end).toBeNull();
		expect(toProjectCardVM(doc, 'pt-BR', media).period.start.label).not.toBe(en.start.label);
	});
});

describe('case-study links', () => {
	const ref = (slug: string, experienceId: string | null): CaseStudyRef => ({
		slug,
		title: { en: `${slug} title`, 'pt-BR': `título ${slug}` },
		pitch: { en: `${slug} pitch`, 'pt-BR': `resumo ${slug}` },
		experienceId
	});
	const slugs = (refs: CaseStudyRef[], slug: string) =>
		relatedCaseStudies(refs, slug, 'en').map((study) => study.slug);

	it('related: up to 3 from the same experience, in display order', () => {
		const refs = [
			ref('a', 'x'),
			ref('b', 'y'),
			ref('c', 'x'),
			ref('d', 'x'),
			ref('e', 'x'),
			ref('f', 'x')
		];
		expect(slugs(refs, 'c')).toEqual(['a', 'd', 'e']);
		expect(relatedCaseStudies(refs, 'c', 'pt-BR')[0]).toEqual({
			slug: 'a',
			title: 'título a',
			pitch: 'resumo a'
		});
	});

	it('related: fewer than 2 from the same experience are topped up with the nearest neighbours', () => {
		const refs = [ref('a', null), ref('b', 'y'), ref('c', null), ref('d', 'z'), ref('e', 'y')];
		// Same experience first, then next/previous by distance.
		expect(slugs(refs, 'b')).toEqual(['e', 'c', 'a']);
		// No experience: neighbours only, the next one before the previous one.
		expect(slugs(refs, 'c')).toEqual(['d', 'b', 'e']);
		expect(slugs(refs, 'a')).toEqual(['b', 'c', 'd']);
		expect(slugs([ref('only', null)], 'only')).toEqual([]);
		expect(slugs(refs, 'missing')).toEqual([]);
	});

	it('each experience lists its published case studies, home and résumé alike', () => {
		const roles = [experience('Acme', '2020-01', null), experience('Globex', '2018-01', '2019-12')];
		const links = {
			experienceIds: ['id-acme', 'id-globex'],
			caseStudies: [ref('one', 'id-acme'), ref('two', 'id-other'), ref('three', 'id-acme')]
		};
		const home = toHomeVM({ ...homeInput(roles), ...links }, 'en', media);
		expect(home.experiences.map((e) => e.caseStudies.map((s) => s.slug))).toEqual([
			['one', 'three'],
			[]
		]);
		const resume = toResumeVM(
			{
				profile: fixtureDoc('profile'),
				experiences: roles,
				education: [],
				certifications: [],
				skills: [],
				resumeLocales: [],
				...links
			},
			'pt-BR',
			media
		);
		expect(resume.experiences[0].caseStudies[0].title).toBe('título one');
		expect(resume.now).toEqual({ role: 'Engenheiro na Acme', company: 'Acme' });
		// Editor previews pass no ids: no links.
		expect(toHomeVM(homeInput(roles), 'en', media).experiences[0].caseStudies).toEqual([]);
	});
});

describe('meta overrides', () => {
	it('blank or absent overrides are null, so pages fall back to their own copy', () => {
		const doc = fixtureDoc('project');
		expect(toProjectPageVM(doc, 'en', media, null).metaTitle).toBeNull();
		doc.metaTitle = { en: '  Short title  ', 'pt-BR': ' ' };
		doc.metaDescription = null;
		expect(toProjectPageVM(doc, 'en', media, null).metaTitle).toBe('Short title');
		expect(toProjectPageVM(doc, 'pt-BR', media, null).metaTitle).toBeNull();
		expect(toProjectPageVM(doc, 'en', media, null).metaDescription).toBeNull();
	});

	it('updatedAt is the last publish as ISO 8601, null in the preview', () => {
		const doc = fixtureDoc('project');
		expect(toProjectPageVM(doc, 'en', media, null).updatedAt).toBeNull();
		const at = new Date('2026-12-01T12:00:00Z');
		expect(toProjectPageVM(doc, 'en', media, null, undefined, at).updatedAt).toBe(
			'2026-12-01T12:00:00.000Z'
		);
	});
});
