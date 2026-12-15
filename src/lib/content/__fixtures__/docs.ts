import type { DocByKind, EntryKind } from '#lib/content/docs.ts';

// One complete (publishable) doc per kind, shared by specs of every slice.
// Asset ids are well-formed uuids that reference no real `media_asset` row.

export const FIXTURE_ASSET_IDS = {
	cover: '00000000-0000-4000-8000-0000000000c1',
	gallery: '00000000-0000-4000-8000-0000000000a1',
	logo: '00000000-0000-4000-8000-0000000000b1',
	avatar: '00000000-0000-4000-8000-0000000000d1',
	testimonialAvatar: '00000000-0000-4000-8000-0000000000e1'
} as const;

const fixtures: DocByKind = {
	project: {
		slug: 'edge-dns-console',
		title: { en: 'Edge DNS console', 'pt-BR': 'Console de DNS na borda' },
		pitch: {
			en: 'A zone editor that cut propagation checks from minutes to seconds.',
			'pt-BR': 'Um editor de zonas que reduziu a checagem de propagação de minutos para segundos.'
		},
		role: { en: 'Lead front-end engineer', 'pt-BR': 'Engenheiro front-end líder' },
		period: { start: '2023-03', end: '2024-06' },
		stack: ['SvelteKit', 'TypeScript', 'PostgreSQL'],
		metrics: [{ label: { en: 'Faster checks', 'pt-BR': 'Checagens mais rápidas' }, value: '12×' }],
		visibility: 'public',
		links: { live: 'https://example.com/console', repo: 'https://github.com/example/console' },
		anonymizedCompany: null,
		experienceId: null,
		cover: {
			assetId: FIXTURE_ASSET_IDS.cover,
			alt: { en: 'Zone list screen', 'pt-BR': 'Tela da lista de zonas' }
		},
		gallery: [
			{
				assetId: FIXTURE_ASSET_IDS.gallery,
				alt: { en: 'Record editor', 'pt-BR': 'Editor de registros' }
			}
		],
		body: {
			en: '## Problem\n\nPropagation checks took **minutes**.\n\n## Outcome\n\nThey now take seconds.',
			'pt-BR':
				'## Problema\n\nAs checagens de propagação levavam **minutos**.\n\n## Resultado\n\nAgora levam segundos.'
		}
	},
	experience: {
		company: 'Acme Cloud',
		companyLogo: {
			assetId: FIXTURE_ASSET_IDS.logo,
			alt: { en: 'Acme Cloud logo', 'pt-BR': 'Logo da Acme Cloud' }
		},
		title: { en: 'Senior software engineer', 'pt-BR': 'Engenheiro de software sênior' },
		period: { start: '2023-03', end: null },
		location: { en: 'São Paulo, Brazil', 'pt-BR': 'São Paulo, Brasil' },
		workMode: 'remote',
		summary: {
			en: 'Builds the DNS management product.',
			'pt-BR': 'Desenvolve o produto de gestão de DNS.'
		},
		highlights: [
			{
				en: 'Shipped the new zone editor.',
				'pt-BR': 'Entregou o novo editor de zonas.'
			}
		],
		stack: ['Svelte', 'Go']
	},
	education: {
		institution: 'University of São Paulo',
		degree: { en: 'Bachelor of Science', 'pt-BR': 'Bacharelado' },
		field: { en: 'Computer Science', 'pt-BR': 'Ciência da Computação' },
		period: { start: '2013-02', end: '2017-12' },
		description: {
			en: 'Thesis on distributed caches.',
			'pt-BR': 'Monografia sobre caches distribuídos.'
		}
	},
	certification: {
		issuer: 'Cloud Native Computing Foundation',
		name: {
			en: 'Certified Kubernetes Application Developer',
			'pt-BR': 'Desenvolvedor de Aplicações Kubernetes Certificado'
		},
		issuedAt: '2022-05',
		expiresAt: '2025-05',
		credentialUrl: 'https://example.com/credential/123'
	},
	skill_group: {
		name: { en: 'Front-end', 'pt-BR': 'Front-end' },
		skills: ['Svelte', 'TypeScript', 'CSS']
	},
	testimonial: {
		author: 'Jordan Lee',
		authorTitle: { en: 'Engineering manager', 'pt-BR': 'Gerente de engenharia' },
		authorUrl: 'https://www.linkedin.com/in/example-jordan',
		relation: {
			en: 'Worked with Alex at Acme Cloud',
			'pt-BR': 'Trabalhou com o Alex na Acme Cloud'
		},
		quote: {
			en: 'Alex turned a vague request into a product our customers asked for by name.',
			'pt-BR': 'O Alex transformou um pedido vago em um produto que nossos clientes pediam pelo nome.'
		},
		originalLocale: 'pt-BR',
		avatar: {
			assetId: FIXTURE_ASSET_IDS.testimonialAvatar,
			alt: { en: 'Portrait of Jordan Lee', 'pt-BR': 'Retrato de Jordan Lee' }
		},
		givenAt: '2024-02'
	},
	profile: {
		name: 'Alex Rivera',
		headline: {
			en: 'Software engineer building fast, accessible web products.',
			'pt-BR': 'Engenheiro de software criando produtos web rápidos e acessíveis.'
		},
		bio: {
			en: 'I design and build web products end to end.',
			'pt-BR': 'Eu projeto e construo produtos web de ponta a ponta.'
		},
		location: { en: 'São Paulo, Brazil', 'pt-BR': 'São Paulo, Brasil' },
		availability: {
			en: 'Open to senior roles',
			'pt-BR': 'Aberto a vagas sênior'
		},
		avatar: {
			assetId: FIXTURE_ASSET_IDS.avatar,
			alt: { en: 'Portrait of Alex Rivera', 'pt-BR': 'Retrato de Alex Rivera' }
		},
		timezone: 'America/Sao_Paulo',
		email: 'alex@example.com',
		linkedinUrl: 'https://www.linkedin.com/in/example',
		githubUrl: 'https://github.com/example'
	}
};

/** A fresh deep copy of the complete fixture doc of `kind`, safe to mutate. */
export function fixtureDoc<K extends EntryKind>(kind: K): DocByKind[K] {
	return structuredClone(fixtures[kind]);
}
