import type { ProjectContent } from '../types.ts';

export default {
	slug: 'ef-harness',
	title: {
		en: 'EF Harness',
		'pt-BR': 'EF Harness'
	},
	pitch: {
		en: 'An open-source plugin for Claude Code and omp that makes a coding agent close the decisions before writing code, name the test that proves each check, and pass one hostile audit before a feature is called done.',
		'pt-BR':
			'Um plugin open source para Claude Code e omp que faz o agente de código fechar as decisões antes de escrever código, dizer qual teste prova cada check e passar por uma auditoria hostil antes de a feature ser dada como pronta.'
	},
	metaTitle: {
		en: 'EF Harness: a plugin for AI coding agents · Micael Lima',
		'pt-BR': 'EF Harness: plugin para agentes de código · Micael Lima'
	},
	metaDescription: {
		en: 'An open-source plugin for Claude Code and omp: the agent closes decisions before coding and passes a hostile audit. On CliniPay, 247 checks got a named proof.',
		'pt-BR':
			'Plugin open source para Claude Code e omp: o agente fecha as decisões antes do código e passa por uma auditoria hostil, com 247 checks provados no CliniPay.'
	},
	role: {
		en: 'Author and maintainer: designed the method and made every call, built with a coding agent',
		'pt-BR':
			'Autor e mantenedor: desenhei o método e tomei todas as decisões, construído com um agente de código'
	},
	period: { start: '2026-08', end: '2026-11' },
	stack: ['Node.js', 'JavaScript', 'Markdown', 'Claude Code', 'omp', 'node:test', 'GitHub Actions'],
	metrics: [
		{
			label: {
				en: 'checks with a named proof on CliniPay, the first feature run through all five stages',
				'pt-BR':
					'checks com prova nomeada no CliniPay, a primeira feature passada pelas cinco etapas'
			},
			value: '247'
		},
		{
			label: {
				en: 'audit rounds on CliniPay: two failed and caught real leaks before the third passed',
				'pt-BR':
					'rodadas de auditoria no CliniPay: duas reprovaram e pegaram vazamentos reais antes da terceira aprovar'
			},
			value: '3'
		},
		{
			label: {
				en: 'tokens a builder loads on a real 10-slice feature, down from about 15k (estimate)',
				'pt-BR':
					'tokens que um builder carrega numa feature real de 10 fatias, antes eram uns 15 mil (estimativa)'
			},
			value: '~4k'
		},
		{
			label: {
				en: 'rulebook errors left after calibrating on a 76-ADR repo, down from 67, all of them real',
				'pt-BR':
					'erros de rulebook que sobraram calibrando num repo com 76 ADRs, eram 67, e todos eram reais'
			},
			value: '5'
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
			en: 'The EF Harness pipeline as five numbered stages, Grill, Feature docs, Discovery, Implement and Audit, with dashed "amend in place" arcs from Implement and Audit back to Feature docs, and the audit marked FAIL, FAIL, PASS.',
			'pt-BR':
				'O pipeline do EF Harness em cinco etapas numeradas, Grill, Feature docs, Discovery, Implement e Audit, com arcos tracejados "amend in place" saindo de Implement e de Audit de volta para Feature docs, e a auditoria marcada FAIL, FAIL, PASS.'
		}
	},
	gallery: [
		{
			file: 'gallery/ef-harness-check.png',
			alt: {
				en: 'Terminal output of the ef-check checker run on one of my own repositories: eight checks summarized, then 14 errors pointing to the exact file and line of each broken reference.',
				'pt-BR':
					'Saída de terminal do ef-check rodando num repositório meu: oito verificações resumidas e 14 erros apontando o arquivo e a linha exatos de cada referência quebrada.'
			}
		},
		{
			file: 'gallery/ef-harness-pipeline.png',
			alt: {
				en: 'A frame of the animated EF Harness pipeline with Stage 4, Implement, highlighted: it produces the feature checklist, where every check names the test that proves it.',
				'pt-BR':
					'Um quadro do pipeline animado do EF Harness com a etapa 4, Implement, em destaque: ela gera o checklist da feature, em que cada check diz qual teste prova ele.'
			}
		},
		{
			file: 'gallery/ef-harness-social.png',
			alt: {
				en: 'The EF Harness social preview card from the GitHub repository, with stages 3, 4 and 5 sending amendments back to stage 2, the feature docs.',
				'pt-BR':
					'O card de prévia social do EF Harness no repositório do GitHub, com as etapas 3, 4 e 5 devolvendo correções para a etapa 2, os docs da feature.'
			}
		}
	]
} satisfies ProjectContent;
