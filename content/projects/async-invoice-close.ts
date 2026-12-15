import type { ProjectContent } from '../types.ts';

export default {
	slug: 'async-invoice-close',
	title: {
		en: 'Async invoice close: an irreversible action you can preview, cancel and resume',
		'pt-BR':
			'Fechamento de faturas assíncrono: uma ação irreversível com preview, cancelamento e retomada'
	},
	pitch: {
		en: 'Made an irreversible bulk invoice close safe at a 5,000-account target scale: preview first, then a job that resumes.',
		'pt-BR':
			'Fechamento de faturas irreversível ficou seguro na escala-alvo de 5.000 contas: preview antes, depois um job que retoma.'
	},
	role: {
		en: 'Driver: design session, API and worker',
		'pt-BR': 'Driver: sessão de design, API e worker'
	},
	period: { start: '2026-06', end: '2026-07' },
	stack: ['Go', 'Fiber', 'MySQL', 'sqlc', 'gocraft/work', 'Dragonfly', 'Ginkgo', 'Mockey'],
	metrics: [
		{
			label: {
				en: 'accounts per cycle day at the target scale',
				'pt-BR': 'contas por dia de ciclo na escala-alvo'
			},
			value: '5k'
		},
		{
			label: {
				en: 'design decisions closed, each with its rejected alternatives',
				'pt-BR': 'decisões de design fechadas, cada uma com as alternativas descartadas'
			},
			value: '16'
		},
		{
			label: {
				en: 'duplicate-check query per run instead of one per account, proven by call-count tests',
				'pt-BR':
					'query de checagem de duplicidade por execução em vez de uma por conta, provado por testes de contagem'
			},
			value: '1'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'A Brazilian DNS-security SaaS for MSPs',
		'pt-BR': 'Uma SaaS brasileira de segurança DNS para MSPs'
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
