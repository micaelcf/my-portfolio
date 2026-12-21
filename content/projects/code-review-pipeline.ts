import type { ProjectContent } from '../types.ts';

export default {
	slug: 'code-review-pipeline',
	title: {
		en: 'Code review pipeline: 11 steps, 6 verticals, findings worth reading',
		'pt-BR': 'Pipeline de code review: 11 etapas, 6 verticais e achados que valem a leitura'
	},
	pitch: {
		en: 'An AI review pipeline that hands teammates only the findings that are real and worth their time, and caught EdgeDNS report endpoints that ignored per-client access before they merged.',
		'pt-BR':
			'Um pipeline de review com IA que entrega aos colegas só os achados reais e que valem o tempo deles, e barrou antes do merge endpoints de relatório do EdgeDNS que ignoravam o acesso por cliente.'
	},
	metaTitle: {
		en: 'AI code review: 11 steps, 6 verticals · Micael Lima',
		'pt-BR': 'Code review com IA: 11 etapas, 6 verticais · Micael Lima'
	},
	metaDescription: {
		en: 'An AI code review pipeline that hands teammates only the real findings, and caught EdgeDNS report endpoints ignoring per-client access before merge.',
		'pt-BR':
			'Pipeline de code review com IA que entrega ao time só os achados reais e barrou endpoints de relatório do EdgeDNS que ignoravam o acesso por cliente.'
	},
	role: {
		en: 'Own initiative, later picked up by teammates: requirements, pipeline design, the review runs and what gets posted',
		'pt-BR':
			'Iniciativa própria, depois adotada pelo time: requisitos, design do pipeline, os reviews e o que vai para o MR'
	},
	period: { start: '2026-05', end: null },
	stack: [
		'Claude Code',
		'omp',
		'MCP',
		'Multi-agent orchestration',
		'Python',
		'Git worktrees',
		'Conventional Comments',
		'JSON',
		'Markdown'
	],
	metrics: [
		{
			label: {
				en: 'review reports across three products since May 2026, re-reviews included',
				'pt-BR': 'relatórios de review em três produtos desde maio de 2026, contando re-reviews'
			},
			value: '130+'
		},
		{
			label: {
				en: 'findings kept out of 202 raised, over 8 measured runs of v4',
				'pt-BR': 'achados mantidos dos 202 levantados, em 8 runs medidos da v4'
			},
			value: '67'
		},
		{
			label: {
				en: 'surviving findings under 80 confidence that the old single cutoff would have dropped',
				'pt-BR':
					'achados sobreviventes abaixo de 80 de confiança que o corte único antigo teria derrubado'
			},
			value: '22'
		},
		{
			label: {
				en: 'files in the merge request where it caught the access-control blocker',
				'pt-BR': 'arquivos no merge request em que ele pegou o blocker de controle de acesso'
			},
			value: '254'
		}
	],
	visibility: 'confidential',
	links: { live: null, repo: null },
	anonymizedCompany: null,
	experience: 'starti',
	featured: true,
	cover: {
		file: 'covers/code-review-pipeline.png',
		alt: {
			en: 'A funnel of 11 steps in 6 phases narrowing down, fed by 6 parallel verticals, over a confidence by severity grid',
			'pt-BR':
				'Um funil de 11 etapas em 6 fases que vai se estreitando, alimentado por 6 verticais em paralelo, sobre uma grade de confiança por severidade'
		}
	},
	gallery: []
} satisfies ProjectContent;
