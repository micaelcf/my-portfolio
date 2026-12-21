import type { ProjectContent } from '../types.ts';

export default {
	slug: 'reports-read-model',
	title: {
		en: 'Reports read model: what a 1.5B-row load test found',
		'pt-BR':
			'Modelo de leitura de relatórios: o que um teste de carga de 1,5 bilhão de linhas achou'
	},
	pitch: {
		en: 'Scheduled CSV and PDF reports for EdgeDNS customers, read from pre-aggregated views that answered up to 85× faster than the raw log in a 1.5B-row load test.',
		'pt-BR':
			'Relatórios agendados em CSV e PDF para clientes do EdgeDNS, lidos de views pré-agregadas que responderam até 85× mais rápido que o log bruto num teste de carga de 1,5 bilhão de linhas.'
	},
	metaTitle: {
		en: 'EdgeDNS reports: a 1.5B-row load test · Micael Lima',
		'pt-BR': 'Relatórios e um teste com 1,5 bilhão de linhas · Micael Lima'
	},
	metaDescription: {
		en: 'Scheduled CSV and PDF reports for EdgeDNS customers, read from pre-aggregated views up to 85× faster than the raw log in a 1.5B-row load test.',
		'pt-BR':
			'Relatórios agendados em CSV e PDF para clientes do EdgeDNS, lidos de views pré-agregadas até 85× mais rápidas que o log bruto com 1,5 bilhão de linhas.'
	},
	role: {
		en: 'Driver: discovery, read model, load test, report API, PDF pipeline and report UI (teammates built the PDF render service and the shared cursor table)',
		'pt-BR':
			'Driver: discovery, modelo de leitura, teste de carga, API de relatórios, pipeline de PDF e UI de relatórios (colegas construíram o serviço de renderização de PDF e a tabela com cursor compartilhada)'
	},
	period: { start: '2026-06', end: '2026-09' },
	stack: [
		'ClickHouse',
		'Go',
		'Fiber',
		'MySQL',
		'Cerbos',
		'Dragonfly',
		'Nuxt 4',
		'ECharts',
		'Gotenberg',
		'Novu',
		'MinIO'
	],
	metrics: [
		{
			label: {
				en: 'faster read of the top blocked categories from a view than from the raw log, warm cache, in the load test',
				'pt-BR':
					'mais rápida a leitura das categorias mais bloqueadas na view do que no log bruto, cache quente, no teste de carga'
			},
			value: '85×'
		},
		{
			label: {
				en: 'rows in 30 days for the biggest client of the worst-case load test, more than a real account may send in a month',
				'pt-BR':
					'linhas em 30 dias no maior cliente do teste de carga de pior caso, mais do que uma conta real pode mandar num mês'
			},
			value: '637M'
		},
		{
			label: {
				en: 'to read 30 days of daily traffic for that client from the views, warm cache, against 1.10 s from the raw log',
				'pt-BR':
					'para ler 30 dias de tráfego diário desse cliente nas views, cache quente, contra 1,10 s no log bruto'
			},
			value: '13 ms'
		},
		{
			label: {
				en: 'report endpoints in the first API handoff',
				'pt-BR': 'endpoints de relatório no primeiro handoff da API'
			},
			value: '18'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'EdgeDNS by Starti',
		'pt-BR': 'EdgeDNS, da Starti'
	},
	experience: 'starti',
	featured: true,
	cover: {
		file: 'covers/reports-read-model.png',
		alt: {
			en: 'Raw DNS events, 1.5 billion rows, folding into families of materialized views that feed dashboards',
			'pt-BR':
				'Eventos DNS brutos, 1,5 bilhão de linhas, condensados em famílias de materialized views que alimentam dashboards'
		}
	},
	gallery: [
		{
			file: 'gallery/reports-read-model-keyset.png',
			alt: {
				en: 'Two query plans side by side: OFFSET with COUNT OVER buffering every row, and a keyset cursor reading a single page',
				'pt-BR':
					'Dois planos de query lado a lado: OFFSET com COUNT OVER guardando todas as linhas em memória, e um cursor keyset lendo uma única página'
			}
		}
	]
} satisfies ProjectContent;
