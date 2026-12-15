import type { ProjectContent } from '../types.ts';

export default {
	slug: 'distributor-billing',
	title: {
		en: 'Distributor billing: a reseller channel with two-level invoices',
		'pt-BR': 'Billing de distribuidores: um canal de revenda com faturas em dois níveis'
	},
	pitch: {
		en: 'Opened a reseller channel and retired manual invoicing: three account layers, two-level invoices, three billing modes.',
		'pt-BR':
			'Abriu um canal de revenda e acabou com a fatura manual: três camadas de conta, faturas em dois níveis e três modos de cobrança.'
	},
	role: {
		en: 'Driver: discovery, RFC and PRD, architecture, API and UI',
		'pt-BR': 'Driver: discovery, RFC e PRD, arquitetura, API e UI'
	},
	period: { start: '2025-12', end: '2026-07' },
	stack: [
		'Go',
		'Fiber',
		'MySQL',
		'sqlc',
		'Cerbos',
		'Nuxt 4',
		'Vue 3',
		'Nuxt UI',
		'Pinia',
		'Ginkgo'
	],
	metrics: [
		{
			label: {
				en: 'support tickets on the billing screens since launch',
				'pt-BR': 'tickets de suporte nas telas de billing desde o lançamento'
			},
			value: '0'
		},
		{
			label: {
				en: 'decisions closed in the v1.3 design session',
				'pt-BR': 'decisões fechadas na sessão de design da v1.3'
			},
			value: '44'
		},
		{
			label: {
				en: 'billing modes, each walking its own price tiers',
				'pt-BR': 'modos de cobrança, cada um percorrendo as próprias faixas de preço'
			},
			value: '3'
		},
		{
			label: {
				en: 'invoice levels: platform to distributor, distributor to account',
				'pt-BR': 'níveis de fatura: plataforma para distribuidor, distribuidor para conta'
			},
			value: '2'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'A Brazilian DNS-security SaaS for MSPs',
		'pt-BR': 'Uma SaaS brasileira de segurança DNS para MSPs'
	},
	experience: 'starti',
	featured: true,
	cover: {
		file: 'covers/distributor-billing.png',
		alt: {
			en: 'Diagram of three account layers, platform, distributors and accounts, with invoices flowing at two levels between them',
			'pt-BR':
				'Diagrama de três camadas de conta, plataforma, distribuidores e contas, com faturas fluindo em dois níveis entre elas'
		}
	},
	gallery: [
		{
			file: 'gallery/distributor-billing-modes.png',
			alt: {
				en: 'The three billing modes side by side, device, client and access point, each walking its own price tiers',
				'pt-BR':
					'Os três modos de cobrança lado a lado, dispositivo, cliente e ponto de acesso, cada um percorrendo as próprias faixas de preço'
			}
		}
	]
} satisfies ProjectContent;
