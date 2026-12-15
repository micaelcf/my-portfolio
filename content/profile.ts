import type { ProfileContent } from './types.ts';

export default {
	name: 'Micael Lima',
	headline: {
		en: 'Product-minded full-stack engineer who starts from the business problem and owns it to production.',
		'pt-BR':
			'Engenheiro full-stack com visão de produto: começo pelo problema do negócio e levo até produção.'
	},
	bio: {
		en: [
			'Partners who wanted to resell our DNS-security product had no way to manage their own customers. Everything went through our support team, and invoices were done by hand. I drove distributor billing from the first conversations with the CPO to production, and it opened a reseller channel.',
			"That's how I like to work. I start from the business problem and talk to the people who'll use the feature before I write a line of code. Then I own it to production, front and back, and come back to see what it changed.",
			"I've been doing this for 5 years, 3+ of them on B2B SaaS, mostly where the money moves. Lately I build a lot with AI agents, so I wrote a plugin that makes them prove what they built before I trust it.",
			"Outside work I'm a dad, and I play more Souls-likes and RPGs than I should admit (they taught me a good part of my English). I treat a production incident like a boss fight: read the patterns, don't panic, roll at the right time."
		].join('\n\n'),
		'pt-BR': [
			'Parceiros que queriam revender o nosso produto de segurança DNS não tinham como gerenciar os próprios clientes. Tudo passava pelo suporte, e a fatura era feita na mão. Conduzi o faturamento de distribuidores desde as primeiras conversas com o CPO até produção, e ele abriu um canal de revenda.',
			'É assim que eu gosto de trabalhar. Começo pelo problema do negócio e converso com quem vai usar a feature antes de escrever a primeira linha de código. Depois levo até produção, front e back, e volto para ver o que mudou.',
			'Faço isso há 5 anos, mais de 3 deles em SaaS B2B, quase sempre onde o dinheiro passa. Hoje construo muito com agentes de IA, então escrevi um plugin que obriga os agentes a provar o que construíram antes de eu confiar no resultado.',
			'Fora do trabalho sou pai, e jogo mais Souls-like e RPG do que deveria admitir (aprendi boa parte do meu inglês com eles). Incidente em produção eu encaro como boss de Souls: leio o padrão, não me desespero e dou o roll na hora certa.'
		].join('\n\n')
	},
	location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
	availability: null,
	avatar: {
		file: 'portrait.png',
		alt: {
			en: 'Micael Lima smiling, with curly dark hair and a white T-shirt',
			'pt-BR': 'Micael Lima sorrindo, de cabelo escuro cacheado e camiseta branca'
		}
	},
	timezone: 'America/Belem',
	email: 'micaelf81@gmail.com',
	linkedinUrl: 'https://www.linkedin.com/in/micael-fernandes21/',
	githubUrl: 'https://github.com/micaelcf'
} satisfies ProfileContent;
