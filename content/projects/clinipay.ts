import type { ProjectContent } from '../types.ts';

export default {
	slug: 'clinipay',
	title: {
		en: 'CliniPay: multi-lender pre-approval',
		'pt-BR': 'CliniPay: pré-aprovação com várias financeiras'
	},
	pitch: {
		en: 'A clinic fills in one form, and the patient watches financing offers from 4 simulated lenders arrive live, with every lender answering or cut off within 10 seconds.',
		'pt-BR':
			'A clínica preenche um cadastro só, e o paciente vê as ofertas de 4 financeiras simuladas chegarem ao vivo, com cada financeira respondendo ou sendo cortada em até 10 segundos.'
	},
	metaTitle: {
		en: 'CliniPay: multi-lender pre-approval · Micael Lima',
		'pt-BR': 'CliniPay: pré-aprovação com várias financeiras · Micael Lima'
	},
	metaDescription: {
		en: 'A clinic fills in one form, and the patient watches offers from 4 simulated lenders arrive live, with every lender answering or cut off within 10 seconds.',
		'pt-BR':
			'A clínica preenche um cadastro só, e o paciente vê as ofertas de 4 financeiras simuladas chegarem ao vivo, cada uma respondendo ou cortada em até 10 s.'
	},
	role: {
		en: 'Solo project, built with a coding agent I directed: product and architecture decisions, code review, hand testing and CI',
		'pt-BR':
			'Projeto solo, feito com um agente de código sob a minha direção: decisões de produto e arquitetura, code review, teste manual e CI'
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
				en: 'simulated lenders queried in parallel, under a 10 s deadline',
				'pt-BR': 'financeiras simuladas consultadas em paralelo, com prazo de 10 s'
			},
			value: '4'
		},
		{
			label: {
				en: 'unit and integration tests, 93 of them against a real Postgres',
				'pt-BR': 'testes unitários e de integração, 93 deles contra um Postgres real'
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
				en: 'hours on the clock from the first prompt to the finished build, a night of sleep included',
				'pt-BR': 'horas no relógio do primeiro prompt ao build pronto, contando uma noite de sono'
			},
			value: '33'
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
			file: 'gallery/clinipay-signup.gif',
			alt: {
				en: 'CliniPay patient signup filled in four steps (patient, contact, financial, review) with fake data, ending on the review screen.',
				'pt-BR':
					'Cadastro de paciente no CliniPay preenchido em quatro etapas (paciente, contato, financeiro, revisão) com dados fictícios, terminando na tela de revisão.'
			}
		},
		{
			file: 'gallery/clinipay-live-offers.gif',
			alt: {
				en: 'Answers from four lenders arriving live on the CliniPay screen, then the patient comparing installment offers and choosing one.',
				'pt-BR':
					'Respostas de quatro financeiras chegando ao vivo na tela do CliniPay; em seguida o paciente compara as parcelas e escolhe uma oferta.'
			}
		},
		{
			file: 'gallery/clinipay-backoffice.png',
			alt: {
				en: 'CliniPay ops dashboard with requested, approved and chosen amounts, and a health table of response times, approval and error rates per lender.',
				'pt-BR':
					'Painel de operação do CliniPay com volumes solicitado, aprovado e escolhido, e uma tabela de saúde com latência, aprovação e erros de cada financeira.'
			}
		},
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
				en: 'The parallel quote: 4 lender calls running at once, each settling as approved, refused or unavailable, the last one cut off at the 10-second deadline.',
				'pt-BR':
					'A cotação em paralelo: 4 chamadas às financeiras ao mesmo tempo, cada uma terminando como aprovada, recusada ou indisponível, e a última cortada no prazo de 10 segundos.'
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
