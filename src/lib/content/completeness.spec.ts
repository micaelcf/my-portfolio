import { describe, expect, it } from 'vite-plus/test';
import { completeness } from '#lib/content/completeness.ts';
import { emptyDoc, type DocByKind, type EntryKind, type MediaRef } from '#lib/content/docs.ts';

const l = (en: string, pt: string) => ({ en, 'pt-BR': pt });
const media = (id: string): MediaRef => ({
	assetId: id,
	alt: l(`Alt ${id}`, `Texto alternativo ${id}`)
});

/** Every field filled, every optional present, so each rule is exercised on a valid value. */
const filled: { [K in EntryKind]: () => DocByKind[K] } = {
	project: () => ({
		slug: 'edge-dns',
		title: l('Edge DNS', 'DNS na borda'),
		pitch: l('Authoritative DNS at the edge.', 'DNS autoritativo na borda.'),
		role: l('Lead engineer', 'Engenheiro líder'),
		period: { start: '2024-01', end: '2025-06' },
		stack: ['Go', 'SvelteKit'],
		metrics: [{ label: l('Zones', 'Zonas'), value: '12k' }],
		visibility: 'public',
		links: { live: 'https://edge.example.dev', repo: 'https://github.com/x/edge' },
		anonymizedCompany: l('A telecom', 'Uma operadora'),
		experienceId: '0b6c1b9e-1c1f-4a54-9c43-3f1a0f6f8f10',
		cover: media('cover'),
		gallery: [media('g1'), media('g2')],
		body: l('# Hello', '# Olá')
	}),
	experience: () => ({
		company: 'Starti',
		companyLogo: media('logo'),
		title: l('Software engineer', 'Engenheiro de software'),
		period: { start: '2023-03', end: null },
		location: l('Brazil', 'Brasil'),
		workMode: 'remote',
		summary: l('Built things.', 'Construí coisas.'),
		highlights: [l('Shipped DNS', 'Entreguei DNS')],
		stack: ['TypeScript']
	}),
	education: () => ({
		institution: 'UFSC',
		degree: l('BSc', 'Bacharelado'),
		field: l('Computer Science', 'Ciência da Computação'),
		period: { start: '2015-02', end: '2019-12' },
		description: l('Thesis on networks.', 'TCC sobre redes.')
	}),
	certification: () => ({
		issuer: 'AWS',
		name: l('Solutions Architect', 'Arquiteto de Soluções'),
		issuedAt: '2024-05',
		expiresAt: '2027-05',
		credentialUrl: 'https://aws.example.com/cert/1'
	}),
	skill_group: () => ({ name: l('Frontend', 'Frontend'), skills: ['Svelte', 'CSS'] }),
	testimonial: () => ({
		author: 'Rafael Cardoso',
		authorTitle: l('Full-stack developer', 'Desenvolvedor full-stack'),
		authorUrl: 'https://www.linkedin.com/in/someone',
		relation: l('Worked with Micael at ENCIBRA', 'Trabalhou com o Micael na ENCIBRA'),
		quote: l('A great teammate.', 'Um grande parceiro de equipe.'),
		originalLocale: 'pt-BR',
		avatar: media('avatar'),
		givenAt: '2025-07'
	}),
	profile: () => ({
		name: 'Micael',
		headline: l('Full-stack engineer', 'Engenheiro full-stack'),
		bio: l('I build web things.', 'Eu construo coisas web.'),
		location: l('Florianópolis, Brazil', 'Florianópolis, Brasil'),
		availability: l('Open to work', 'Disponível'),
		avatar: media('avatar'),
		timezone: 'America/Sao_Paulo',
		email: 'me@example.dev',
		linkedinUrl: 'https://linkedin.com/in/me',
		githubUrl: 'https://github.com/me'
	})
};

const KINDS = Object.keys(filled) as EntryKind[];

describe('completeness', () => {
	describe('per kind', () => {
		it.each(KINDS)('%s: emptyDoc is incomplete', (kind) => {
			const result = completeness(kind, emptyDoc(kind));
			expect(result.ok).toBe(false);
			expect(result.missing.length).toBeGreaterThan(0);
		});

		it.each(KINDS)('%s: a filled doc is complete', (kind) => {
			expect(completeness(kind, filled[kind]())).toEqual({ ok: true, missing: [] });
		});
	});

	it('localized half', () => {
		const doc = filled.project();
		doc.title = l('Edge DNS', ' \t\n ');
		expect(completeness('project', doc)).toEqual({
			ok: false,
			missing: [{ path: 'title', locale: 'pt-BR' }]
		});
	});

	describe('optional localized', () => {
		it('is complete when null', () => {
			const profile = filled.profile();
			profile.availability = null;
			const education = filled.education();
			education.description = null;
			expect(completeness('profile', profile)).toEqual({ ok: true, missing: [] });
			expect(completeness('education', education)).toEqual({ ok: true, missing: [] });
		});

		it('is incomplete when only one locale is filled', () => {
			const profile = filled.profile();
			profile.availability = l('', 'Disponível');
			expect(completeness('profile', profile)).toEqual({
				ok: false,
				missing: [{ path: 'availability', locale: 'en' }]
			});

			const education = filled.education();
			education.description = l('Thesis on networks.', '');
			expect(completeness('education', education)).toEqual({
				ok: false,
				missing: [{ path: 'description', locale: 'pt-BR' }]
			});
		});
	});

	describe('alt and https', () => {
		it('reports a MediaRef with blank pt-BR alt', () => {
			const doc = filled.project();
			doc.cover = { assetId: 'cover', alt: l('A cover', '   ') };
			expect(completeness('project', doc).missing).toEqual([
				{ path: 'cover.alt', locale: 'pt-BR' }
			]);

			const profile = filled.profile();
			profile.avatar = { assetId: 'avatar', alt: l('Me', '') };
			expect(completeness('profile', profile).missing).toEqual([
				{ path: 'avatar.alt', locale: 'pt-BR' }
			]);
		});

		it('reports an http URL', () => {
			const profile = filled.profile();
			profile.githubUrl = 'http://x.dev';
			expect(completeness('profile', profile)).toEqual({
				ok: false,
				missing: [{ path: 'githubUrl', locale: null }]
			});

			const project = filled.project();
			project.links.live = 'http://x.dev';
			expect(completeness('project', project).missing).toEqual([
				{ path: 'links.live', locale: null }
			]);

			const cert = filled.certification();
			cert.credentialUrl = 'http://x.dev';
			expect(completeness('certification', cert).missing).toEqual([
				{ path: 'credentialUrl', locale: null }
			]);
		});
	});

	describe('testimonial', () => {
		it('needs author, title, relation, quote in both locales and the month given', () => {
			const doc = emptyDoc('testimonial');
			expect(completeness('testimonial', doc).missing).toEqual([
				{ path: 'author', locale: null },
				{ path: 'authorTitle', locale: 'en' },
				{ path: 'authorTitle', locale: 'pt-BR' },
				{ path: 'relation', locale: 'en' },
				{ path: 'relation', locale: 'pt-BR' },
				{ path: 'quote', locale: 'en' },
				{ path: 'quote', locale: 'pt-BR' },
				{ path: 'givenAt', locale: null }
			]);
		});

		it('is complete without a LinkedIn URL or an avatar', () => {
			const doc = filled.testimonial();
			doc.authorUrl = null;
			doc.avatar = null;
			expect(completeness('testimonial', doc)).toEqual({ ok: true, missing: [] });
		});

		it('refuses a non-https LinkedIn URL and an avatar without alt text', () => {
			const doc = filled.testimonial();
			doc.authorUrl = 'http://www.linkedin.com/in/someone';
			doc.avatar = { assetId: 'avatar', alt: l('', 'Retrato') };
			expect(completeness('testimonial', doc).missing).toEqual([
				{ path: 'authorUrl', locale: null },
				{ path: 'avatar.alt', locale: 'en' }
			]);
		});
	});
});
