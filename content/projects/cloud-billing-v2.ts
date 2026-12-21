import type { ProjectContent } from '../types.ts';

export default {
	slug: 'cloud-billing-v2',
	title: {
		en: "Cloud billing where a closed invoice's numbers stay frozen",
		'pt-BR': 'Faturamento de cloud em que os números de uma fatura fechada não mudam mais'
	},
	pitch: {
		en: 'MSPs see what their cloud costs so far this month and where it is heading, can buy resource pools at a fixed price, and get closed invoices whose amounts never change.',
		'pt-BR':
			'Os MSPs veem quanto a cloud já custou no mês e para onde o valor está indo, podem contratar pools de recursos a preço fixo e recebem faturas fechadas cujos valores não mudam mais.'
	},
	metaTitle: {
		en: 'Vituax cloud billing with frozen invoices · Micael Lima',
		'pt-BR': 'Faturamento da Vituax com faturas congeladas · Micael Lima'
	},
	metaDescription: {
		en: "MSPs on Vituax see what their cloud costs this month and where it's heading, buy resource pools at a fixed price, and get closed invoices with frozen amounts.",
		'pt-BR':
			'Na Vituax, os MSPs veem quanto a cloud já custou no mês e para onde vai, contratam pools a preço fixo e recebem faturas fechadas com valores congelados.'
	},
	role: {
		en: 'Driver: discovery, API contract, billing backend, billing UI and backoffice',
		'pt-BR':
			'Driver: discovery, contrato da API, backend de faturamento, telas de faturamento e backoffice'
	},
	period: { start: '2026-08', end: '2026-10' },
	stack: [
		'Nuxt 4',
		'Vue 3',
		'TanStack Query',
		'TanStack Form',
		'Zod',
		'shadcn-vue',
		'Unovis',
		'Express',
		'Prisma',
		'MySQL'
	],
	metrics: [
		{
			label: {
				en: 'days from the first design session to the September release, pools included',
				'pt-BR': 'dias da primeira sessão de design até o release de setembro, com pools'
			},
			value: '20'
		},
		{
			label: {
				en: 'closed invoices changed when the daily-peak fix ran against a production backup',
				'pt-BR':
					'faturas fechadas alteradas quando o fix do pico diário rodou num backup de produção'
			},
			value: '0'
		},
		{
			label: {
				en: 'amounts computed in the browser',
				'pt-BR': 'valores calculados no navegador'
			},
			value: '0'
		},
		{
			label: {
				en: 'billing engine behind every invoice after October, down from two',
				'pt-BR': 'motor de cobrança por trás de toda fatura depois de outubro, antes eram dois'
			},
			value: '1'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'Vituax by Starti',
		'pt-BR': 'Vituax, da Starti'
	},
	experience: 'starti',
	featured: false,
	cover: {
		file: 'covers/cloud-billing-v2.png',
		alt: {
			en: 'Five numbered steps from daily usage per VM to a subtotal with packages, a discount applied once at close, a minimum-commitment top-up and an invoice frozen at close',
			'pt-BR':
				'Cinco etapas numeradas, do uso diário por VM até um subtotal com pacotes, um desconto aplicado uma vez no fechamento, o complemento do consumo mínimo e uma fatura congelada no fechamento'
		}
	},
	gallery: []
} satisfies ProjectContent;
