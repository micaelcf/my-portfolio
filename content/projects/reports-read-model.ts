import type { ProjectContent } from '../types.ts';

export default {
	slug: 'reports-read-model',
	title: {
		en: 'Reports read model: dashboards that survive 1.5B rows',
		'pt-BR': 'Modelo de leitura de relatórios: dashboards que aguentam 1,5 bilhão de linhas'
	},
	pitch: {
		en: 'Up to 85× faster aggregate reads in a 1.5B-row load test, after finding the query that ran reports out of memory.',
		'pt-BR':
			'Leituras agregadas até 85× mais rápidas num teste de carga de 1,5 bilhão de linhas, depois de achar a query que estourava a memória.'
	},
	role: {
		en: 'Driver: load test, read model, API and report UI',
		'pt-BR': 'Driver: teste de carga, modelo de leitura, API e UI dos relatórios'
	},
	period: { start: '2026-06', end: '2026-09' },
	stack: [
		'ClickHouse',
		'Go',
		'Fiber',
		'Vector',
		'MySQL',
		'Nuxt 4',
		'ECharts',
		'Gotenberg',
		'Novu',
		'MinIO'
	],
	metrics: [
		{
			label: {
				en: 'faster aggregate reads in a 1.5B-row load test',
				'pt-BR': 'leituras agregadas mais rápidas num teste de carga de 1,5 bilhão de linhas'
			},
			value: 'up to 85×'
		},
		{
			label: {
				en: 'rows in the production-scale load test I built',
				'pt-BR': 'linhas no teste de carga em escala de produção que eu montei'
			},
			value: '1.5B'
		},
		{
			label: {
				en: 'log listing in the load test: out of memory at 9.32 GiB, then one keyset page under a 2.5 GB cap',
				'pt-BR':
					'listagem de logs no teste de carga: estourava a memória em 9,32 GiB, depois uma página keyset com teto de 2,5 GB'
			},
			value: '0.366 s'
		},
		{
			label: {
				en: 'slowest view-family read on the 637M-row client, flat whatever the client size',
				'pt-BR':
					'leitura mais lenta nas famílias de views no cliente de 637 mi de linhas, estável qualquer que seja o tamanho'
			},
			value: '≤ 1.85 s'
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
		file: 'covers/reports-read-model.png',
		alt: {
			en: 'Raw DNS events, 1.5 billion rows, folding into tiers of materialized views that feed dashboards',
			'pt-BR':
				'Eventos DNS brutos, 1,5 bilhão de linhas, condensados em camadas de materialized views que alimentam dashboards'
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
