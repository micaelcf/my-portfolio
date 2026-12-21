import type { ProjectContent } from '../types.ts';

export default {
	slug: 'legacy-api-rewrite',
	title: {
		en: 'Rewriting a 374-route legacy API beside the old one, on the same database',
		'pt-BR': 'Reescrevendo uma API legada de 374 rotas ao lado da antiga, no mesmo banco'
	},
	pitch: {
		en: 'The backend of Vituax, a white-label cloud for MSPs, rebuilt beside the old one on the same database, so MSPs moved to a new panel while the old front kept running.',
		'pt-BR':
			'O backend da Vituax, uma cloud white label para MSPs, refeito ao lado do antigo no mesmo banco, para os MSPs passarem para um painel novo com o front antigo ainda no ar.'
	},
	metaTitle: {
		en: 'A 374-route API rewrite on a shared database · Micael Lima',
		'pt-BR': 'Reescrita de uma API legada de 374 rotas · Micael Lima'
	},
	metaDescription: {
		en: "Vituax's backend, rebuilt beside the legacy API on one database: MSPs moved to a new panel while the old one ran, and a warm cache made public reads 5× faster.",
		'pt-BR':
			'A API nova da Vituax roda ao lado da legada no mesmo banco, com o painel antigo no ar, e o cache quente deixou a leitura pública 5× mais rápida num benchmark.'
	},
	role: {
		en: 'Driver: audit, migration plan, architecture and the new API, with a teammate on QA, code review and the release',
		'pt-BR':
			'Driver: auditoria, plano de migração, arquitetura e a API nova, com um colega no QA, no code review e na release'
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
				en: 'days from the first commit to the production release',
				'pt-BR': 'dias do primeiro commit à release de produção'
			},
			value: '36'
		},
		{
			label: {
				en: 'public-read throughput with a warm cache, single-machine benchmark (845 to 4,322 req/s)',
				'pt-BR':
					'vazão da leitura pública com cache quente, benchmark numa máquina só (de 845 para 4.322 req/s)'
			},
			value: '5×'
		},
		{
			label: {
				en: 'p50 latency on an authenticated list, same benchmark (4.48 to 2.17 ms)',
				'pt-BR': 'de latência p50 numa lista autenticada, mesmo benchmark (de 4,48 para 2,17 ms)'
			},
			value: '-52%'
		},
		{
			label: {
				en: 'test files that mock the database, down from about 150 of 430 in the legacy API',
				'pt-BR': 'arquivos de teste que mockam o banco, contra uns 150 de 430 na API legada'
			},
			value: '0'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'Vituax by Starti',
		'pt-BR': 'Vituax, da Starti'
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
