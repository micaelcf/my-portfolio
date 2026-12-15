import type { ProjectContent } from '../types.ts';

export default {
	slug: 'crash-game',
	title: {
		en: 'Crash Game: provably fair, exactly-once money',
		'pt-BR': 'Crash Game: rodadas comprováveis, dinheiro sem duplicidade'
	},
	pitch: {
		en: 'A multiplayer crash game where any player can verify a round and the wallet never double-debits. Built solo in a week.',
		'pt-BR':
			'Um crash multiplayer em que qualquer jogador verifica a rodada e a carteira nunca debita em dobro. Feito sozinho em uma semana.'
	},
	role: {
		en: 'Solo build: game engine, wallet, frontend and infra',
		'pt-BR': 'Projeto solo: motor do jogo, carteira, frontend e infra'
	},
	period: { start: '2026-05', end: '2026-05' },
	stack: [
		'NestJS',
		'Fastify',
		'RabbitMQ',
		'PostgreSQL',
		'MikroORM',
		'TanStack Start',
		'Socket.IO',
		'Kong',
		'Logto',
		'Grafana'
	],
	metrics: [
		{
			label: {
				en: 'commits in one week, solo',
				'pt-BR': 'commits em uma semana, sozinho'
			},
			value: '110'
		},
		{
			label: {
				en: 'spec and test files, including cross-service E2E',
				'pt-BR': 'arquivos de spec e teste, incluindo E2E entre serviços'
			},
			value: '43'
		},
		{
			label: {
				en: 'command to start the whole stack, identity provider included',
				'pt-BR': 'comando para subir a stack inteira, provedor de identidade incluído'
			},
			value: '1'
		}
	],
	visibility: 'public',
	links: { live: null, repo: 'https://github.com/micaelcf/crash-game-cassino' },
	anonymizedCompany: null,
	experience: null,
	featured: false,
	cover: {
		file: 'covers/crash-game.png',
		alt: {
			en: 'A rising multiplier curve that suddenly crashes, drawn over a sketch of two services exchanging messages through an outbox and an inbox.',
			'pt-BR':
				'Uma curva de multiplicador subindo até estourar, desenhada sobre um esboço de dois serviços trocando mensagens por outbox e inbox.'
		}
	},
	gallery: [
		{
			file: 'gallery/crash-game-architecture.png',
			alt: {
				en: 'Architecture: Kong and Logto in front, the games and wallets services exchanging events through RabbitMQ, each with its own outbox and inbox.',
				'pt-BR':
					'Arquitetura: Kong e Logto na frente, os serviços de games e wallets trocando eventos pelo RabbitMQ, cada um com seu outbox e inbox.'
			}
		}
	]
} satisfies ProjectContent;
