import type { ProjectContent } from '../types.ts';

export default {
	slug: 'crash-game',
	title: {
		en: 'Crash Game: verifiable rounds and a wallet that ignores duplicates',
		'pt-BR': 'Crash Game: rodadas verificáveis e uma carteira que ignora duplicatas'
	},
	pitch: {
		en: 'A multiplayer crash game where players can recompute any past round in their browser, and the wallet applies each bet and each win once, even when a message arrives twice.',
		'pt-BR':
			'Um crash multiplayer em que o jogador recalcula qualquer rodada passada no navegador, e a carteira aplica cada aposta e cada ganho uma vez só, mesmo quando a mensagem chega duas vezes.'
	},
	metaTitle: {
		en: 'Crash Game with verifiable rounds · Micael Lima',
		'pt-BR': 'Crash Game com rodadas verificáveis · Micael Lima'
	},
	metaDescription: {
		en: 'A multiplayer crash game where players recompute any past round in the browser, and the wallet applies each bet and win once, even if a message comes twice.',
		'pt-BR':
			'Um crash multiplayer em que o jogador recalcula qualquer rodada no navegador, e a carteira aplica cada aposta e ganho uma vez só, mesmo com mensagem repetida.'
	},
	role: {
		en: 'Solo build with coding agents I directed: game engine, wallet service, frontend and infra',
		'pt-BR':
			'Projeto solo com agentes de código que eu dirigi: motor do jogo, serviço de carteira, frontend e infra'
	},
	period: { start: '2026-05', end: '2026-05' },
	stack: [
		'NestJS',
		'Fastify',
		'RabbitMQ',
		'PostgreSQL',
		'MikroORM',
		'Bun',
		'TanStack Start',
		'Socket.IO',
		'Kong',
		'Logto',
		'Prometheus',
		'Grafana'
	],
	metrics: [
		{
			label: {
				en: 'days from the first commit to the complete game',
				'pt-BR': 'dias do primeiro commit ao jogo completo'
			},
			value: '5'
		},
		{
			label: {
				en: 'unit tests across both services and the frontend, all passing locally',
				'pt-BR': 'testes unitários nos dois serviços e no frontend, todos passando local'
			},
			value: '197'
		},
		{
			label: {
				en: 'command to start the whole stack, identity provider included',
				'pt-BR': 'comando para subir a stack inteira, provedor de identidade incluído'
			},
			value: '1'
		},
		{
			label: {
				en: 'of rounds crash at 1.00x, which is where the house edge comes from',
				'pt-BR': 'das rodadas estouram em 1,00x, e é daí que vem a vantagem da casa'
			},
			value: '1%'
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
			file: 'gallery/crash-game-round.gif',
			alt: {
				en: 'A real round: a 50 BRL bet, the multiplier climbing, a cash-out at 1.50x, the round crashing at 3.17x and the balance updating to 925.',
				'pt-BR':
					'Uma rodada de verdade: aposta de 50 BRL, o multiplicador subindo, saque em 1,50x, a rodada estourando em 3,17x e o saldo atualizado para 925.'
			}
		},
		{
			file: 'gallery/crash-game-architecture.png',
			alt: {
				en: 'Architecture: Kong in front, Logto beside it as the identity provider, and the games and wallets services exchanging events through RabbitMQ, each with its own outbox and inbox.',
				'pt-BR':
					'Arquitetura: o Kong na frente, o Logto ao lado como provedor de identidade, e os serviços de games e wallets trocando eventos pelo RabbitMQ, cada um com seu outbox e inbox.'
			}
		}
	]
} satisfies ProjectContent;
