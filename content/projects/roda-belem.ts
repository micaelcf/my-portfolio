import type { ProjectContent } from '../types.ts';

export default {
	slug: 'roda-belem',
	title: {
		en: 'Roda Belém: an accessibility map',
		'pt-BR': 'Roda Belém: um mapa de acessibilidade'
	},
	pitch: {
		en: 'A crowdsourced map that tells you if you can get into a place in Belém, scored on 12 concrete accessibility criteria.',
		'pt-BR':
			'Um mapa colaborativo que diz se dá para entrar num lugar em Belém, com 12 critérios concretos de acessibilidade.'
	},
	role: {
		en: 'Solo build: product, Go API and mobile app',
		'pt-BR': 'Projeto solo: produto, API em Go e app mobile'
	},
	period: { start: '2023-04', end: '2023-07' },
	stack: [
		'Go',
		'chi',
		'sqlc',
		'MySQL',
		'SvelteKit',
		'Capacitor',
		'Google Maps',
		'Tailwind CSS',
		'Docker'
	],
	metrics: [
		{
			label: {
				en: 'concrete accessibility criteria per place',
				'pt-BR': 'critérios concretos de acessibilidade por lugar'
			},
			value: '12'
		},
		{
			label: {
				en: 'place IDs the cuckoo filter can track to skip places already saved',
				'pt-BR': 'IDs de lugares que o cuckoo filter comporta para pular os já salvos'
			},
			value: '10M'
		},
		{
			label: {
				en: 'commits across the app and the API, solo',
				'pt-BR': 'commits entre o app e a API, sozinho'
			},
			value: '50'
		}
	],
	visibility: 'public',
	links: { live: null, repo: 'https://github.com/micaelcf/roda-belem' },
	anonymizedCompany: null,
	experience: null,
	featured: false,
	cover: {
		file: 'covers/roda-belem.png',
		alt: {
			en: 'A map pin surrounded by icons for the 12 accessibility criteria, such as ramp, elevator, Braille and Libras.',
			'pt-BR':
				'Um pin de mapa cercado pelos ícones dos 12 critérios de acessibilidade, como rampa, elevador, Braille e Libras.'
		}
	},
	gallery: []
} satisfies ProjectContent;
