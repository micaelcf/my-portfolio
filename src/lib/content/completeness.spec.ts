import { describe, expect, it } from 'vite-plus/test';
import { completeness, metaWarnings } from '#lib/content/completeness.ts';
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

	describe('email', () => {
		it.each([
			'me',
			'me@',
			'@example.dev',
			'me@example',
			'me @example.dev',
			' me@example.dev',
			'me@@example.dev',
			'me@exa mple.dev',
			'.me@example.dev',
			'me..you@example.dev',
			'me@-example.dev',
			'me@example.dev.',
			// Characters a `mailto:` URI cannot carry verbatim (RFC 6068 would percent-encode them).
			'me?subject=hi@example.dev',
			'me#x@example.dev',
			'me%41@example.dev',
			'me&you@example.dev'
		])('refuses %j', (email) => {
			const profile = filled.profile();
			profile.email = email;
			expect(completeness('profile', profile)).toEqual({
				ok: false,
				missing: [{ path: 'email', locale: null }]
			});
		});

		it.each(['me@example.dev', 'first.last+tag@mail.example.co.uk', "o'neil_x-1@a-b.io"])(
			'accepts %j',
			(email) => {
				const profile = filled.profile();
				profile.email = email;
				expect(completeness('profile', profile)).toEqual({ ok: true, missing: [] });
			}
		);
	});

	describe('time zone', () => {
		it.each(['Mars/Base', 'America/Nowhere', ' '])('refuses %j', (timezone) => {
			const profile = filled.profile();
			profile.timezone = timezone;
			expect(completeness('profile', profile)).toEqual({
				ok: false,
				missing: [{ path: 'timezone', locale: null }]
			});
		});

		it.each(['UTC', 'America/Belem', 'Etc/GMT+3'])('accepts %j', (timezone) => {
			const profile = filled.profile();
			profile.timezone = timezone;
			expect(completeness('profile', profile)).toEqual({ ok: true, missing: [] });
		});
	});

	describe('string lists', () => {
		it('refuses an item repeated in skills or stack, ignoring case and surrounding blanks', () => {
			const group = filled.skill_group();
			group.skills = ['Svelte', 'CSS', ' svelte '];
			expect(completeness('skill_group', group)).toEqual({
				ok: false,
				missing: [{ path: 'skills.2', locale: null }]
			});

			const experience = filled.experience();
			experience.stack = ['TypeScript', 'Go', 'typescript'];
			expect(completeness('experience', experience).missing).toEqual([
				{ path: 'stack.2', locale: null }
			]);

			const project = filled.project();
			project.stack = ['Go', 'GO', 'go'];
			expect(completeness('project', project).missing).toEqual([
				{ path: 'stack.1', locale: null },
				{ path: 'stack.2', locale: null }
			]);
		});

		it('reports a blank item once, as missing, not as a duplicate', () => {
			const group = filled.skill_group();
			group.skills = ['Svelte', ' ', ''];
			expect(completeness('skill_group', group).missing).toEqual([
				{ path: 'skills.1', locale: null },
				{ path: 'skills.2', locale: null }
			]);
		});
	});

	describe('month order', () => {
		it.each(['project', 'experience', 'education'] as const)(
			'%s: refuses a period that ends before it starts',
			(kind) => {
				const doc = filled[kind]();
				doc.period = { start: '2024-05', end: '2024-04' };
				expect(completeness(kind, doc)).toEqual({
					ok: false,
					missing: [{ path: 'period.end', locale: null }]
				});
			}
		);

		it.each(['project', 'experience', 'education'] as const)(
			'%s: accepts a one-month period and an ongoing one',
			(kind) => {
				const doc = filled[kind]();
				doc.period = { start: '2024-05', end: '2024-05' };
				expect(completeness(kind, doc)).toEqual({ ok: true, missing: [] });
				doc.period = { start: '2024-05', end: null };
				expect(completeness(kind, doc)).toEqual({ ok: true, missing: [] });
			}
		);

		it('compares across years', () => {
			const doc = filled.education();
			doc.period = { start: '2019-12', end: '2019-02' };
			expect(completeness('education', doc).missing).toEqual([
				{ path: 'period.end', locale: null }
			]);
			doc.period = { start: '2019-12', end: '2020-01' };
			expect(completeness('education', doc).ok).toBe(true);
		});

		it('certification: refuses an expiry before the issue month', () => {
			const cert = filled.certification();
			cert.expiresAt = '2024-04';
			expect(completeness('certification', cert)).toEqual({
				ok: false,
				missing: [{ path: 'expiresAt', locale: null }]
			});
			cert.expiresAt = null;
			expect(completeness('certification', cert).ok).toBe(true);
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

describe('meta length warnings', () => {
	it('flag a title over 60 and a description outside 120-160, per locale, never blocking publish', () => {
		const project = {
			...filled.project(),
			metaTitle: l('T'.repeat(61), 'T'.repeat(60)),
			metaDescription: l('D'.repeat(119), 'D'.repeat(161))
		};
		expect(metaWarnings(project)).toEqual([
			{ path: 'metaTitle', locale: 'en', length: 61 },
			{ path: 'metaDescription', locale: 'en', length: 119 },
			{ path: 'metaDescription', locale: 'pt-BR', length: 161 }
		]);
		expect(completeness('project', project)).toEqual({ ok: true, missing: [] });
	});

	it('pass at the limits and when blank or absent (the page falls back)', () => {
		expect(
			metaWarnings({ metaTitle: l('T'.repeat(60), ''), metaDescription: l('D'.repeat(120), '  ') })
		).toEqual([]);
		expect(metaWarnings({ metaDescription: l('D'.repeat(160), 'D'.repeat(140)) })).toEqual([]);
		expect(metaWarnings({ metaTitle: null, metaDescription: null })).toEqual([]);
		expect(metaWarnings({})).toEqual([]);
	});
});
