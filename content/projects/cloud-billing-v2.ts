import type { ProjectContent } from '../types.ts';

export default {
	slug: 'cloud-billing-v2',
	title: {
		en: 'Cloud billing where a frozen invoice stays frozen',
		'pt-BR': 'Faturamento de cloud em que fatura congelada continua congelada'
	},
	pitch: {
		en: 'Closed invoices that never change, decimal money end to end, and resource pools redesigned after the stakeholder pushed back.',
		'pt-BR':
			'Fatura fechada que não muda mais, dinheiro decimal de ponta a ponta e pools de recursos redesenhados depois do stakeholder.'
	},
	role: {
		en: 'Driver: discovery, API contract, backend and billing UI',
		'pt-BR': 'Driver: discovery, contrato da API, backend e telas de faturamento'
	},
	period: { start: '2026-08', end: '2026-10' },
	stack: [
		'Nuxt 4',
		'Vue 3',
		'TanStack Query',
		'TanStack Form',
		'Zod',
		'shadcn-vue',
		'Express',
		'Prisma',
		'MySQL'
	],
	metrics: [
		{
			label: {
				en: 'billing endpoints plus action endpoints',
				'pt-BR': 'endpoints de faturamento mais endpoints de ação'
			},
			value: '10 + 4'
		},
		{
			label: {
				en: 'i18n keys, each in 3 languages',
				'pt-BR': 'chaves de i18n, cada uma em 3 idiomas'
			},
			value: '524'
		},
		{
			label: {
				en: 'amounts computed in the browser',
				'pt-BR': 'valores calculados no navegador'
			},
			value: '0'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'A Brazilian white-label cloud for MSPs',
		'pt-BR': 'Uma cloud white-label brasileira para MSPs'
	},
	experience: 'starti',
	featured: false,
	cover: {
		file: 'covers/cloud-billing-v2.png',
		alt: {
			en: 'A billing waterfall stepping from gross usage through pool coverage, pool price and usage outside the pool, sealed as a frozen invoice',
			'pt-BR':
				'Uma cascata de faturamento que vai do consumo bruto, passa pela cobertura do pool, pelo preço do pool e pelo uso fora dele, com o selo de fatura congelada'
		}
	},
	gallery: []
} satisfies ProjectContent;
