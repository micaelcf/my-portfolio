import type { ProjectContent } from '../types.ts';

export default {
	slug: 'legacy-api-rewrite',
	title: {
		en: 'Rewriting a 374-route legacy API without a big-bang cutover',
		'pt-BR': 'Reescrevendo uma API legada de 374 rotas sem virada única'
	},
	pitch: {
		en: 'A 374-route legacy API rebuilt beside the old one on a shared database: 86 env vars down to 8, zero mocked tests.',
		'pt-BR':
			'Uma API legada de 374 rotas refeita ao lado da antiga, no mesmo banco: de 86 variáveis de ambiente para 8 e zero mock.'
	},
	role: {
		en: 'Driver: audit, architecture and API rewrite',
		'pt-BR': 'Driver: auditoria, arquitetura e reescrita da API'
	},
	period: { start: '2026-10', end: '2026-11' },
	stack: [
		'Bun',
		'Elysia',
		'Drizzle ORM',
		'MySQL',
		'better-auth',
		'BullMQ',
		'Dragonfly',
		'Zod',
		'pino',
		'Vitest'
	],
	metrics: [
		{
			label: {
				en: 'public-read throughput, single-machine benchmark (warm cache)',
				'pt-BR': 'vazão da leitura pública, benchmark numa máquina só (cache aquecido)'
			},
			value: '5.1×'
		},
		{
			label: {
				en: 'lower p50 on an authenticated list, same benchmark',
				'pt-BR': 'de latência p50 numa lista autenticada, mesmo benchmark'
			},
			value: '-52%'
		},
		{
			label: {
				en: 'env vars required to boot (down from 86)',
				'pt-BR': 'variáveis de ambiente obrigatórias para subir (eram 86)'
			},
			value: '8'
		},
		{
			label: {
				en: 'test files mocking the ORM (down from 204)',
				'pt-BR': 'arquivos de teste com ORM mockado (eram 204)'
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
	featured: true,
	cover: {
		file: 'covers/legacy-api-rewrite.png',
		alt: {
			en: 'A legacy API and a new API side by side on one shared database, with routes moving from the old side to the new one',
			'pt-BR':
				'Uma API legada e uma API nova lado a lado sobre o mesmo banco, com rotas passando do lado antigo para o novo'
		}
	},
	gallery: [
		{
			file: 'gallery/legacy-api-rewrite-benchmark.png',
			alt: {
				en: 'Before and after bar chart: public reads from 845 to 4,322 requests per second, p50 latency from 4.48 to 2.17 ms, boot from 1,129 to 544 ms',
				'pt-BR':
					'Gráfico de barras antes e depois: leitura pública de 845 para 4.322 requisições por segundo, latência p50 de 4,48 para 2,17 ms, boot de 1.129 para 544 ms'
			}
		}
	]
} satisfies ProjectContent;
