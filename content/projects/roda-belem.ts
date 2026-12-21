import type { ProjectContent } from '../types.ts';

export default {
	slug: 'roda-belem',
	title: {
		en: 'Roda Belém: an accessibility map',
		'pt-BR': 'Roda Belém: um mapa de acessibilidade'
	},
	pitch: {
		en: 'An accessibility map for Belém, designed so people tag a place against 12 concrete criteria, like a ramp, an adapted bathroom or Libras; the map and place discovery work, and the review side was never finished.',
		'pt-BR':
			'Um mapa de acessibilidade para Belém, pensado para as pessoas marcarem um lugar com 12 critérios concretos, como rampa, banheiro adaptado ou Libras; o mapa e a descoberta de lugares funcionam, e a parte de avaliações não foi terminada.'
	},
	metaTitle: {
		en: 'Roda Belém: an accessibility map · Micael Lima',
		'pt-BR': 'Roda Belém: um mapa de acessibilidade · Micael Lima'
	},
	metaDescription: {
		en: 'An accessibility map for Belém where people tag a place against 12 criteria, like a ramp or Libras. The map works, and the review side was never finished.',
		'pt-BR':
			'Um mapa de acessibilidade de Belém onde as pessoas marcam lugares com 12 critérios, como rampa ou Libras. O mapa funciona, e as avaliações não foram terminadas.'
	},
	role: {
		en: 'University team project: all of the code, the research and the product calls; teammates made the presentation and talked to people about the app',
		'pt-BR':
			'Projeto de equipe na universidade: todo o código, a pesquisa e as decisões de produto; a equipe fez a apresentação e conversou com as pessoas sobre o app'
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
		'Flowbite Svelte',
		'Docker'
	],
	metrics: [
		{
			label: {
				en: 'accessibility criteria a review can tag, from ramp to Libras',
				'pt-BR': 'critérios de acessibilidade que uma avaliação pode marcar, de rampa a Libras'
			},
			value: '12'
		},
		{
			label: {
				en: 'MiB for the cuckoo filter that remembers 10 million Google place IDs, down from about 114 with the Bloom filter sized for 100 million it replaced',
				'pt-BR':
					'MiB para o cuckoo filter que lembra 10 milhões de IDs de lugares do Google, contra uns 114 do Bloom filter para 100 milhões que ele substituiu'
			},
			value: '32'
		},
		{
			label: {
				en: 'known places in view that let the app skip Google and answer from its own database',
				'pt-BR':
					'lugares conhecidos na tela para o app pular o Google e responder pelo próprio banco'
			},
			value: '16+'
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
			en: 'A map pin at the centre of 12 labelled spokes, one per accessibility criterion: ramp, elevator, Braille, Libras and more.',
			'pt-BR':
				'Um pin de mapa no centro de 12 raios com rótulo, um por critério de acessibilidade: rampa, elevador, Braille, Libras e outros.'
		}
	},
	gallery: [
		{
			file: 'gallery/roda-belem-landing.png',
			alt: {
				en: "Roda Belém landing page: the logo, the tagline about getting around easily and inclusively, a 'Começar' button and a drawing of a woman in a wheelchair.",
				'pt-BR':
					"Página inicial do Roda Belém: logo, a frase sobre locomoção fácil e inclusiva, o botão 'Começar' e a ilustração de uma mulher em cadeira de rodas."
			}
		}
	]
} satisfies ProjectContent;
