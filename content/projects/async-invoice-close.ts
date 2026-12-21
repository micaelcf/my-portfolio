import type { ProjectContent } from '../types.ts';

export default {
	slug: 'async-invoice-close',
	title: {
		en: 'Async invoice close: an irreversible action you can preview, cancel and resume',
		'pt-BR':
			'Fechamento de faturas assíncrono: uma ação irreversível com preview, cancelamento e retomada'
	},
	pitch: {
		en: "Finance sees what a billing day's close will touch before starting it, then follows it as a job that can be cancelled and picks up where it stopped after a crash.",
		'pt-BR':
			'O financeiro vê o que o fechamento de um dia de cobrança vai tocar antes de disparar, e depois acompanha tudo como um job que pode ser cancelado e retoma de onde parou depois de uma queda.'
	},
	metaTitle: {
		en: 'Async invoice close with preview and resume · Micael Lima',
		'pt-BR': 'Fechamento de faturas com preview e retomada · Micael Lima'
	},
	metaDescription: {
		en: 'The EdgeDNS invoice close as a background job: finance previews the run, can cancel it, and a crash resumes it, built ahead of 5,000 accounts on one day.',
		'pt-BR':
			'O fechamento de faturas do EdgeDNS virou um job: o financeiro vê a prévia, pode cancelar, e uma queda retoma de onde parou, pensado para 5.000 contas num dia.'
	},
	role: {
		en: 'Driver: design session, RFC, API, worker and the frontend flow',
		'pt-BR': 'Driver: sessão de design, RFC, API, worker e o fluxo do frontend'
	},
	period: { start: '2026-06', end: '2026-07' },
	stack: ['Go', 'Fiber', 'MySQL', 'sqlc', 'gocraft/work', 'Ginkgo', 'Mockey', 'Nuxt 4', 'Vue 3'],
	metrics: [
		{
			label: {
				en: 'accounts on one billing day, the target scale the design was built ahead of',
				'pt-BR':
					'contas num mesmo dia de cobrança, a escala-alvo para a qual o design foi feito antes da hora'
			},
			value: '5k'
		},
		{
			label: {
				en: 'days from the design session to the API and worker, tests included',
				'pt-BR': 'dias da sessão de design até a API e o worker prontos, com testes'
			},
			value: '6'
		},
		{
			label: {
				en: 'duplicate-check query per run for top-level accounts, where the old close ran one per account',
				'pt-BR':
					'query de checagem de duplicidade por execução para as contas de nível superior, onde o fechamento antigo fazia uma por conta'
			},
			value: '1'
		},
		{
			label: {
				en: 'new automated specs, from the 5,000-account fixture to a real-MySQL suite',
				'pt-BR':
					'specs automatizadas novas, da fixture de 5.000 contas a uma suíte contra MySQL de verdade'
			},
			value: '74'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'EdgeDNS by Starti',
		'pt-BR': 'EdgeDNS, da Starti'
	},
	experience: 'starti',
	featured: false,
	cover: {
		file: 'covers/async-invoice-close.png',
		alt: {
			en: 'A job lifecycle, scope, preview, enqueue, poll and report, with a resume cursor looping back into the run',
			'pt-BR':
				'O ciclo de vida de um job, escopo, preview, enfileiramento, consulta e relatório, com um cursor de retomada voltando para a execução'
		}
	},
	gallery: []
} satisfies ProjectContent;
