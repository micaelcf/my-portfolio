import type { ProjectContent } from '../types.ts';

export default {
	slug: 'clinipay',
	title: {
		en: 'CliniPay: multi-lender pre-approval',
		'pt-BR': 'CliniPay: pré-aprovação com várias financeiras'
	},
	pitch: {
		en: 'Patient financing offers from 4 lenders in parallel, live on screen within 10 seconds, from one clinic form.',
		'pt-BR':
			'Ofertas de financiamento de 4 financeiras em paralelo, ao vivo na tela em até 10 segundos, com um cadastro só.'
	},
	role: {
		en: 'Solo build: product, architecture, API and UI',
		'pt-BR': 'Projeto solo: produto, arquitetura, API e UI'
	},
	period: { start: '2026-10', end: '2026-10' },
	stack: [
		'TanStack Start',
		'React',
		'Elysia',
		'Bun',
		'PostgreSQL',
		'pg-boss',
		'Drizzle ORM',
		'TypeBox',
		'Vitest',
		'Playwright'
	],
	metrics: [
		{
			label: {
				en: 'lenders queried in parallel, under a 10 s deadline',
				'pt-BR': 'financeiras consultadas em paralelo, com prazo de 10 s'
			},
			value: '4'
		},
		{
			label: {
				en: 'unit and integration tests on a real Postgres',
				'pt-BR': 'testes unitários e de integração num Postgres real'
			},
			value: '274'
		},
		{
			label: {
				en: 'browser E2E tests',
				'pt-BR': 'testes E2E no navegador'
			},
			value: '81'
		},
		{
			label: {
				en: 'hours to build it, in one session with an AI agent',
				'pt-BR': 'horas para construir, numa única sessão com um agente de IA'
			},
			value: '~30'
		}
	],
	visibility: 'public',
	links: { live: null, repo: 'https://github.com/micaelcf/clinipay' },
	anonymizedCompany: null,
	experience: null,
	featured: true,
	cover: {
		file: 'covers/clinipay.png',
		alt: {
			en: 'One request fanning out to 4 lenders, circled by a ring that marks the 10-second deadline.',
			'pt-BR':
				'Uma requisição se abrindo para 4 financeiras, cercada por um anel que marca o prazo de 10 segundos.'
		}
	},
	gallery: [
		{
			file: 'gallery/clinipay-journey.png',
			alt: {
				en: 'The CliniPay flow: patient signup, live pre-approval from each lender, then the offers to compare and choose.',
				'pt-BR':
					'O fluxo do CliniPay: cadastro do paciente, pré-aprovação ao vivo de cada financeira e as ofertas para comparar e escolher.'
			}
		},
		{
			file: 'gallery/clinipay-fan-out.png',
			alt: {
				en: 'The parallel quote: 4 lender calls running at once, each settling as approved, refused or unavailable before the 10-second deadline.',
				'pt-BR':
					'A cotação em paralelo: 4 chamadas às financeiras ao mesmo tempo, cada uma terminando como aprovada, recusada ou indisponível antes do prazo de 10 segundos.'
			}
		},
		{
			file: 'gallery/clinipay-live-updates.png',
			alt: {
				en: 'Live status over SSE: the screen updating each lender as its answer arrives.',
				'pt-BR':
					'Status ao vivo por SSE: a tela atualizando cada financeira assim que a resposta chega.'
			}
		}
	]
} satisfies ProjectContent;
