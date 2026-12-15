import type { ProjectContent } from '../types.ts';

export default {
	slug: 'ef-harness',
	title: {
		en: 'EF Harness',
		'pt-BR': 'EF Harness'
	},
	pitch: {
		en: 'AI agents that close the decisions first and prove what they built: an open-source plugin for Claude Code and omp.',
		'pt-BR':
			'Agentes de IA que fecham as decisões antes e provam o que construíram: um plugin open source para Claude Code e omp.'
	},
	role: {
		en: 'Author and maintainer',
		'pt-BR': 'Autor e mantenedor'
	},
	period: { start: '2026-09', end: '2026-11' },
	stack: ['Node.js', 'JavaScript', 'Markdown', 'Claude Code', 'omp', 'node:test', 'GitHub Actions'],
	metrics: [
		{
			label: {
				en: 'deterministic gates in ef-check',
				'pt-BR': 'gates determinísticos no ef-check'
			},
			value: '7'
		},
		{
			label: {
				en: 'tokens per builder on a real 10-slice feature (was 15k)',
				'pt-BR': 'tokens por builder numa feature real de 10 fatias (eram 15k)'
			},
			value: '~4k'
		},
		{
			label: {
				en: 'checks with named proofs on CliniPay',
				'pt-BR': 'checks com prova nomeada no CliniPay'
			},
			value: '247'
		},
		{
			label: {
				en: 'adversarial audits on CliniPay, FAIL → FAIL → PASS',
				'pt-BR': 'auditorias adversariais no CliniPay, FAIL → FAIL → PASS'
			},
			value: '3'
		}
	],
	visibility: 'public',
	links: { live: null, repo: 'https://github.com/micaelcf/ef-harness' },
	anonymizedCompany: null,
	experience: null,
	featured: true,
	cover: {
		file: 'covers/ef-harness.png',
		alt: {
			en: 'The EF Harness pipeline as 5 connected stages: Grill, Feature docs, Discovery, Implement and Audit.',
			'pt-BR':
				'O pipeline do EF Harness em 5 etapas ligadas: Grill, Docs da feature, Discovery, Implementação e Auditoria.'
		}
	},
	gallery: [
		{
			file: 'gallery/ef-harness-pipeline.png',
			alt: {
				en: 'A frame of the animated EF Harness pipeline diagram, with stages 3, 4 and 5 sending amendments back to the RFC.',
				'pt-BR':
					'Um quadro do diagrama animado do pipeline do EF Harness, com as etapas 3, 4 e 5 devolvendo correções ao RFC.'
			}
		},
		{
			file: 'gallery/ef-harness-social.png',
			alt: {
				en: 'The EF Harness social preview card from the GitHub repository.',
				'pt-BR': 'O card de prévia social do EF Harness no repositório do GitHub.'
			}
		}
	]
} satisfies ProjectContent;
