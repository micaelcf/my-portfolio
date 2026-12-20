import type { ProjectContent } from '../types.ts';

export default {
	slug: 'distributor-billing',
	title: {
		en: 'Distributor billing: a reseller channel with two-level invoices',
		'pt-BR': 'Billing de distribuidores: um canal de revenda com faturas em dois níveis'
	},
	pitch: {
		en: 'MSP partners resell our DNS security under their own brand and prices, and the platform bills both sides: us to them, them to their customers.',
		'pt-BR':
			'Parceiros MSP revendem nossa segurança DNS com a marca e o preço deles, e a plataforma fatura os dois lados: a gente cobra o distribuidor, o distribuidor cobra os clientes.'
	},
	role: {
		en: 'Driver: discovery, RFC and PRD, data model, billing engine, API and all of the UI',
		'pt-BR': 'Driver: discovery, RFC e PRD, modelo de dados, motor de billing, API e toda a UI'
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
				en: 'days from the first commit to v1, against an estimate of 8 to 12 weeks with three developers',
				'pt-BR':
					'dias do primeiro commit à v1, contra uma estimativa de 8 a 12 semanas com três devs'
			},
			value: '37'
		},
		{
			label: {
				en: 'automated specs on the billing and distributor code by the time v1 shipped',
				'pt-BR': 'specs automatizadas no código de billing e distribuidor quando a v1 saiu'
			},
			value: '500+'
		},
		{
			label: {
				en: 'invoice levels: we bill the distributor, the distributor bills its accounts',
				'pt-BR':
					'níveis de fatura: a gente cobra o distribuidor, o distribuidor cobra as contas dele'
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
			en: 'Three account layers, platform, distributors and accounts, with invoices at two levels between them',
			'pt-BR':
				'Três camadas de conta, plataforma, distribuidores e contas, com faturas em dois níveis entre elas'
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
