import type { ProfileContent } from './types.ts';

export default {
	name: 'Micael Lima',
	headline: {
		en: 'Product-minded senior full-stack engineer who starts from the business problem and owns it to production.',
		'pt-BR':
			'Engenheiro full-stack sênior com visão de produto: começo pelo problema do negócio e levo até produção.'
	},
	metaTitle: {
		en: 'Micael Lima · Senior full-stack engineer in Belém, Brazil',
		'pt-BR': 'Micael Lima · Engenheiro full-stack sênior em Belém'
	},
	metaDescription: {
		en: 'Senior full-stack engineer in Belém, Brazil, building B2B SaaS where the money moves: billing, reports, and now Vituax, a white-label cloud for MSPs.',
		'pt-BR':
			'Engenheiro full-stack sênior em Belém, construindo SaaS B2B onde o dinheiro passa: faturamento, relatórios e agora a Vituax, uma cloud white-label para MSPs.'
	},
	bio: {
		en: [
			'Most of my days now go into Vituax, a full cloud platform that MSPs resell under their own brand: virtual machines, a terminal and VM console in the browser, custom domains, and billing down to the monthly invoice. I rebuilt its APIs and reorganized the infrastructure so that every partner is a tenant of one platform, not a copy of it.',
			"Whatever the product, I work the same way. I start from the business problem and talk to the people who'll use the feature before I write a line of code. Then I own it to production, front and back, and come back to see what it changed.",
			"I've been doing this for 5 years, 3+ of them on B2B SaaS, mostly where the money moves: billing and reports on EdgeDNS, a DNS-security SaaS for MSPs, and now a whole cloud. Lately I build a lot with AI agents, so I wrote a plugin that makes them prove what they built before I trust it.",
			"Outside work I'm a dad, and I play more Souls-likes and RPGs than I should admit (they taught me a good part of my English). I treat a production incident like a boss fight: read the patterns, don't panic, roll at the right time."
		].join('\n\n'),
		'pt-BR': [
			'Hoje a maior parte dos meus dias vai para a Vituax, uma plataforma de cloud completa que MSPs revendem com a própria marca: máquinas virtuais, terminal e console da VM no navegador, domínios próprios e faturamento até a fatura do mês. Reconstruí as APIs e reorganizei a infraestrutura para que cada parceiro seja um tenant de uma única plataforma, e não uma cópia dela.',
			'Seja qual for o produto, trabalho do mesmo jeito. Começo pelo problema do negócio e converso com quem vai usar a feature antes de escrever a primeira linha de código. Depois levo até produção, front e back, e volto para ver o que mudou.',
			'Faço isso há 5 anos, mais de 3 deles em SaaS B2B, quase sempre onde o dinheiro passa: faturamento e relatórios no EdgeDNS, um SaaS de segurança DNS para MSPs, e agora uma cloud inteira. Hoje construo muito com agentes de IA, então escrevi um plugin que obriga os agentes a provar o que construíram antes de eu confiar no resultado.',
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
