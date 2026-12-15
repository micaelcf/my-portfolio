import type { ProjectContent } from '../types.ts';

export default {
	slug: 'code-review-pipeline',
	title: {
		en: 'Code review pipeline: 11 stages, 6 verticals, findings worth reading',
		'pt-BR': 'Pipeline de code review: 11 etapas, 6 verticais e achados que valem a leitura'
	},
	pitch: {
		en: 'Caught an access-control defect before merge with an 11-stage AI review pipeline that scores confidence apart from severity.',
		'pt-BR':
			'Pegou um defeito de controle de acesso antes do merge com um pipeline de review por IA que separa confiança de severidade.'
	},
	role: {
		en: 'Own initiative: design, agent specs and scoring',
		'pt-BR': 'Iniciativa própria: design, specs dos agentes e pontuação'
	},
	period: { start: '2026-05', end: null },
	stack: [
		'Claude Code',
		'MCP',
		'Multi-agent orchestration',
		'Git worktrees',
		'Conventional Comments',
		'JSON',
		'Markdown'
	],
	metrics: [
		{
			label: {
				en: 'reviews across two products and two teams',
				'pt-BR': 'reviews em dois produtos e dois times'
			},
			value: '~117'
		},
		{
			label: { en: 'stages in 6 phases', 'pt-BR': 'etapas em 6 fases' },
			value: '11'
		},
		{
			label: {
				en: 'review verticals running in parallel',
				'pt-BR': 'verticais de review rodando em paralelo'
			},
			value: '6'
		},
		{
			label: {
				en: 'confidence a blocker needs to surface, against 85 for a nitpick',
				'pt-BR': 'confiança que um blocker precisa para aparecer, contra 85 de um nitpick'
			},
			value: '50'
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
		file: 'covers/code-review-pipeline.png',
		alt: {
			en: 'A funnel of 11 stages in 6 phases narrowing down, fed by 6 parallel verticals, over a confidence by severity grid',
			'pt-BR':
				'Um funil de 11 etapas em 6 fases que vai se estreitando, alimentado por 6 verticais em paralelo, sobre uma grade de confiança por severidade'
		}
	},
	gallery: []
} satisfies ProjectContent;
