import type { TestimonialContent } from './types.ts';

/** LinkedIn recommendations, quoted verbatim in `originalLocale`; the other locale is a faithful translation. */
export default [
	{
		author: 'Rafael Cardoso',
		authorTitle: {
			en: 'Full-stack developer',
			'pt-BR': 'Desenvolvedor full-stack'
		},
		authorUrl: 'https://www.linkedin.com/in/rafaelcardoso11/',
		relation: {
			en: 'Worked with Micael at ENCIBRA',
			'pt-BR': 'Trabalhou com o Micael na ENCIBRA'
		},
		quote: {
			en: 'I had the opportunity to work with Micael at Encibra, where he worked as a fullstack developer using technologies like NestJS, Go, Next.js (React), AWS and others. Besides being very smart and enthusiastic about topics like AI, LLMs and Svelte, Micael was always a great teammate: collaborative, attentive, a good listener and willing to help. I recommend him with confidence!',
			'pt-BR':
				'Tive a oportunidade de trabalhar com o Micael na Encibra, onde ele atuava como desenvolvedor fullstack usando tecnologias como NestJS, Go, Next.js (React), AWS e outras. Além de ser muito inteligente e entusiasta em temas como IA, LLMs e Svelte, o Micael sempre foi um grande parceiro de equipe — colaborativo, atencioso, ouvinte e disposto a ajudar. Recomendo com confiança!'
		},
		originalLocale: 'pt-BR',
		avatar: null,
		givenAt: '2025-07'
	},
	{
		author: 'Renan Olovics',
		authorTitle: {
			en: 'Senior Full Stack and AI Engineer',
			'pt-BR': 'Engenheiro Full Stack e de IA Sênior'
		},
		authorUrl: 'https://www.linkedin.com/in/renan-olovics/',
		relation: {
			en: 'Worked with Micael at Febrafar',
			'pt-BR': 'Trabalhou com o Micael na Febrafar'
		},
		quote: {
			en: "I worked with Micael at Febrafar, and he was always someone with strong technical knowledge. He consistently provided valuable help, not only with basic tasks but also with more advanced challenges. I often saw him receive praise for his soft skills as well. Bringing him into a company means having someone committed not only to improving the code but also to contributing to the company's overall growth.",
			'pt-BR':
				'Trabalhei com o Micael na Febrafar, e ele sempre foi alguém com um conhecimento técnico sólido. Ele ajudava de forma consistente e valiosa, não só em tarefas básicas, mas também em desafios mais avançados. Muitas vezes vi elogiarem também as soft skills dele. Trazer o Micael para uma empresa é ter alguém comprometido não só em melhorar o código, mas também em contribuir para o crescimento da empresa como um todo.'
		},
		originalLocale: 'en',
		avatar: null,
		givenAt: '2025-06'
	},
	{
		author: 'Breno Lira',
		authorTitle: {
			en: 'Senior Svelte and TypeScript Developer at Globant',
			'pt-BR': 'Desenvolvedor Svelte e TypeScript Sênior na Globant'
		},
		authorUrl: 'https://www.linkedin.com/in/brenoliradev/',
		relation: {
			en: 'Worked with Micael at Febrafar',
			'pt-BR': 'Trabalhou com o Micael na Febrafar'
		},
		quote: {
			en: [
				'I worked alongside Micael at Febrafar, and Micael is an excellent teammate. Always trying to understand the project and dig deeper into the problem. He doesn\'t settle for "acceptable" solutions, always seeking excellence and an understanding of the product\'s business rules.',
				'When I joined Febrafar, Micael had already been there for a year and was a key bridge in my onboarding, always willing to answer any questions I had. I was his teammate on a groundbreaking project that used artificial intelligence in a really novel way.'
			].join('\n\n'),
			'pt-BR': [
				'Atuei junto do Micael na Febrafar, Micael é um excelente parceiro de equipe. Sempre buscando entender o projeto e aprofundar-se na problemática. Ele não se contenta com soluções "aceitáveis" sempre buscando excelência e entendimento das regras de negócio do produto.',
				'Quando entrei na Febrafar, Micael já atuava nela há um ano e foi ponte crucial no meu onboarding, sempre disposto a responder quaisquer perguntas que eu tivesse. Atuei como parceiro de equipe dele num projeto inovador que utilizava inteligência artificial de uma forma bem inovadora.'
			].join('\n\n')
		},
		originalLocale: 'pt-BR',
		avatar: null,
		givenAt: '2025-06'
	}
] satisfies TestimonialContent[];
