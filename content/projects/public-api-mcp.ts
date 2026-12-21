import type { ProjectContent } from '../types.ts';

export default {
	slug: 'public-api-mcp',
	title: {
		en: 'A public API and MCP server generated from one route registry',
		'pt-BR': 'API pública e servidor MCP gerados de um único registro de rotas'
	},
	pitch: {
		en: "MSPs, their clients and AI agents automate Vituax, a white-label cloud, over REST and MCP, on the MSP's own domain, through the same routes the panel uses.",
		'pt-BR':
			'MSPs, os clientes deles e agentes de IA automatizam a Vituax, uma cloud white-label, por REST e MCP, no domínio do próprio MSP, pelas mesmas rotas que o painel usa.'
	},
	metaTitle: {
		en: 'Public API and MCP server from one registry · Micael Lima',
		'pt-BR': 'API pública e servidor MCP de um só registro · Micael Lima'
	},
	metaDescription: {
		en: "MSPs, their clients and AI agents automate Vituax over REST and MCP: 186 operations on the MSP's own domain, through the same routes the panel uses.",
		'pt-BR':
			'MSPs, os clientes deles e agentes de IA automatizam a Vituax por REST e MCP: 186 operações no domínio do MSP, pelas mesmas rotas que o painel usa.'
	},
	role: {
		en: "Owned it end to end: design, API, MCP server, OAuth, edge routing and the panel's settings screens",
		'pt-BR':
			'Dono da feature de ponta a ponta: design, API, servidor MCP, OAuth, roteamento na borda e as telas de configuração do painel'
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
				en: 'operations open to scripts and AI agents over REST and MCP',
				'pt-BR': 'operações abertas para scripts e agentes de IA por REST e MCP'
			},
			value: '186'
		},
		{
			label: {
				en: 'generic MCP tools that reach every one of those operations',
				'pt-BR': 'tools MCP genéricas que alcançam todas essas operações'
			},
			value: '4'
		},
		{
			label: {
				en: 'defects found by mapping the routes and fixed before any route went public',
				'pt-BR':
					'defeitos achados no mapa das rotas e corrigidos antes de qualquer rota ficar pública'
			},
			value: '13'
		},
		{
			label: {
				en: 'days from the first design question to the release',
				'pt-BR': 'dias da primeira pergunta de design até o release'
			},
			value: '16'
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
		file: 'covers/public-api-mcp.png',
		alt: {
			en: 'One route registry branching into a REST API and an MCP server, used by API keys, OAuth apps and AI agents on several white-label hosts',
			'pt-BR':
				'Um registro de rotas que se divide numa API REST e num servidor MCP, usados por chaves de API, apps OAuth e agentes de IA em vários hosts white-label'
		}
	},
	gallery: []
} satisfies ProjectContent;
