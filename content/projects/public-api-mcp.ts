import type { ProjectContent } from '../types.ts';

export default {
	slug: 'public-api-mcp',
	title: {
		en: 'A public API and MCP server generated from one route registry',
		'pt-BR': 'API pública e servidor MCP gerados de um único registro de rotas'
	},
	pitch: {
		en: 'MSPs, their clients and AI agents got machine access through the same routes the panel uses, opted in one route at a time.',
		'pt-BR':
			'MSPs, os clientes deles e agentes de IA ganharam acesso por máquina pelas mesmas rotas do painel, liberadas uma a uma.'
	},
	role: {
		en: 'Driver: grill, RFC, API, MCP server and settings UI',
		'pt-BR': 'Driver: grill, RFC, API, servidor MCP e telas de configuração'
	},
	period: { start: '2026-11', end: '2026-11' },
	stack: [
		'Bun',
		'Elysia',
		'better-auth',
		'OAuth 2.1',
		'Model Context Protocol',
		'Zod',
		'BullMQ',
		'Dragonfly',
		'Scalar',
		'Nuxt 4'
	],
	metrics: [
		{
			label: {
				en: 'routes parsed and classified before exposing any',
				'pt-BR': 'rotas lidas e classificadas antes de expor qualquer uma'
			},
			value: '366'
		},
		{
			label: {
				en: 'checks with a named proof, across 20 build slices',
				'pt-BR': 'checks com prova nomeada, em 20 fatias de construção'
			},
			value: '261'
		},
		{
			label: {
				en: 'generic MCP tools covering every exposed operation',
				'pt-BR': 'tools MCP genéricas cobrindo toda operação exposta'
			},
			value: '4'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: {
		en: 'A Brazilian white-label cloud for MSPs',
		'pt-BR': 'Uma cloud white-label brasileira para MSPs'
	},
	experience: 'starti',
	featured: false,
	cover: {
		file: 'covers/public-api-mcp.png',
		alt: {
			en: 'One route registry branching into a REST API and an MCP server, used by API keys and AI agents on several white-label hosts',
			'pt-BR':
				'Um registro de rotas que se divide numa API REST e num servidor MCP, usados por chaves de API e agentes de IA em vários hosts white-label'
		}
	},
	gallery: []
} satisfies ProjectContent;
