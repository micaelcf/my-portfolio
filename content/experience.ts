import type { ExperienceContent } from './types.ts';

export default [
	{
		key: 'starti',
		company: 'Starti',
		companyLogo: {
			file: 'logos/starti.png',
			alt: { en: 'Starti logo', 'pt-BR': 'Logo da Starti' }
		},
		title: { en: 'Full-Stack Engineer', 'pt-BR': 'Engenheiro Full-Stack' },
		period: { start: '2025-08', end: null },
		location: { en: 'São Paulo, Brazil', 'pt-BR': 'São Paulo, Brasil' },
		workMode: 'remote',
		summary: {
			en: "Starti is a Brazilian IT-security and operations company, in the market since 2007 with 300+ partners. Since August 2026 most of my time goes into Vituax, the group's white-label cloud: a full cloud platform MSPs resell under their own brand, where I rebuilt the APIs and the app as v2, billing included, and reorganized the infrastructure for multi-tenancy. On EdgeDNS, its DNS-security SaaS for MSPs, I've written about half of the code in the product today, front and back, and drove the features where the money moves, from distributor billing to reports.",
			'pt-BR':
				'A Starti é uma empresa brasileira de segurança e operações de TI, no mercado desde 2007, com mais de 300 parceiros. Desde agosto de 2026 a maior parte do meu tempo vai para a Vituax, a cloud white-label do grupo: uma plataforma de cloud completa que MSPs revendem com a própria marca, onde reconstruí as APIs e o app como v2, faturamento incluído, e reorganizei a infraestrutura para multi-tenant. No EdgeDNS, o SaaS de segurança DNS da empresa para MSPs, escrevi cerca de metade do código que está hoje no produto, front e back, e conduzi as features onde o dinheiro passa, do faturamento de distribuidores aos relatórios.'
		},
		highlights: [
			{
				en: 'On Vituax, replaced the 374-route legacy API with a new one running beside it on the same database, with a test that fails on any unmapped route; it went to production in the November 2026 release, MSPs run on it, and public reads with a warm cache got 5× faster in a single-machine benchmark.',
				'pt-BR':
					'Na Vituax, substituí a API legada de 374 rotas por uma nova rodando ao lado dela no mesmo banco, com um teste que falha em qualquer rota sem mapeamento; ela entrou em produção no release de novembro de 2026, os MSPs já rodam nela, e as leituras públicas com cache quente ficaram 5× mais rápidas num benchmark em uma única máquina.'
			},
			{
				en: "Reorganized Vituax's APIs and infrastructure for a multi-tenant, white-label cloud: one platform serving every partner under its own brand.",
				'pt-BR':
					'Reorganizei as APIs e a infraestrutura da Vituax para uma cloud multi-tenant e white-label: uma única plataforma atendendo cada parceiro com a própria marca.'
			},
			{
				en: 'Drove distributor accounts from discovery with the head of product to production, with the data model, billing engine, API and all of the UI: partners resell under their own brand and prices, with two-level invoices, live since October 2026.',
				'pt-BR':
					'Conduzi as contas de distribuidor do discovery com o head de produto até produção, com o modelo de dados, o motor de billing, a API e toda a UI: os parceiros revendem com a própria marca e preço, com faturas em dois níveis, em produção desde outubro de 2026.'
			},
			{
				en: 'Built the billing screens, where every total explains the rules behind it, and an in-app onboarding tour: the screens have had zero support tickets and one minor bug (since fixed), and the tour reduced support questions after launch.',
				'pt-BR':
					'Construí as telas de faturamento, em que cada total explica as regras por trás dele, e um tour de onboarding no app: as telas tiveram zero chamados no suporte e um único bug pequeno (já corrigido), e o tour reduziu as dúvidas no suporte depois do lançamento.'
			},
			{
				en: 'Designed the reports read model on materialized views by time grain, then load-tested it on 1.5 billion rows: aggregate reads ran up to 85× faster than the raw log, and the test found the one listing query that ran out of memory.',
				'pt-BR':
					'Desenhei o modelo de leitura dos relatórios com views materializadas por granularidade de tempo e depois fiz o teste de carga com 1,5 bilhão de linhas: as leituras agregadas ficaram até 85× mais rápidas que o log bruto, e o teste achou a única listagem que estourava a memória.'
			},
			{
				en: 'Rebuilt the invoice close ahead of the 5,000-account target scale, where a single request would time out, as a resumable background job with a preview before anything irreversible happens.',
				'pt-BR':
					'Refiz o fechamento de faturas antes de chegar na escala-alvo de 5.000 contas, em que uma única requisição daria timeout, como um job em segundo plano que retoma de onde parou e mostra uma prévia antes de qualquer passo irreversível.'
			},
			{
				en: 'Built an AI code-review pipeline on my own initiative that teammates picked up; across 130+ reviews in three products, it caught EdgeDNS report endpoints that ignored per-client access scope before merge.',
				'pt-BR':
					'Por iniciativa própria, criei um pipeline de code review com IA que o time adotou; em mais de 130 revisões em três produtos, ele barrou antes do merge endpoints de relatório do EdgeDNS que ignoravam o escopo de acesso por cliente.'
			}
		],
		stack: [
			'Go',
			'Fiber',
			'sqlc',
			'MySQL',
			'ClickHouse',
			'Dragonfly',
			'Python',
			'TypeScript',
			'Vue 3',
			'Nuxt 4',
			'Nuxt UI',
			'Tailwind CSS',
			'Bun',
			'Elysia',
			'Drizzle',
			'better-auth',
			'BullMQ',
			'Docker',
			'GitLab CI',
			'GitHub Actions'
		]
	},
	{
		key: 'digital-republic',
		company: 'Digital Republic',
		companyLogo: {
			file: 'logos/digital-republic.png',
			alt: { en: 'Digital Republic logo', 'pt-BR': 'Logo da Digital Republic' }
		},
		title: { en: 'Full-Stack Engineer', 'pt-BR': 'Engenheiro Full-Stack' },
		period: { start: '2025-10', end: '2026-02' },
		location: { en: 'São Paulo, Brazil', 'pt-BR': 'São Paulo, Brasil' },
		workMode: 'remote',
		summary: {
			en: 'Digital Republic is a São Paulo software house that builds web and mobile products and runs development squads for other companies. On a part-time contract, I worked on a customer-facing web product and the APIs behind it.',
			'pt-BR':
				'A Digital Republic é uma software house de São Paulo que desenvolve produtos web e mobile e monta squads de desenvolvimento para outras empresas. Como PJ, em meio período, trabalhei em um produto web usado por clientes e nas APIs por trás dele.'
		},
		highlights: [
			{
				en: 'Shipped performance and UX fixes in existing product flows where customers were getting stuck.',
				'pt-BR':
					'Entreguei correções de performance e UX em fluxos do produto que já estavam no ar, nos pontos onde os clientes travavam.'
			},
			{
				en: 'Built a reusable design system that made new features faster to ship.',
				'pt-BR':
					'Criei um design system reutilizável que deixou as novas features mais rápidas de entregar.'
			},
			{
				en: 'Built and maintained the REST APIs behind those flows on Google Cloud.',
				'pt-BR': 'Desenvolvi e mantive as APIs REST por trás desses fluxos no Google Cloud.'
			}
		],
		stack: [
			'Next.js',
			'React',
			'TypeScript',
			'Node.js',
			'NestJS',
			'Prisma',
			'PostgreSQL',
			'Google Cloud',
			'Radix UI',
			'Docker'
		]
	},
	{
		key: 'happyloop',
		company: 'HappyLoop',
		companyLogo: {
			file: 'logos/happyloop.png',
			alt: { en: 'HappyLoop logo', 'pt-BR': 'Logo da HappyLoop' }
		},
		title: { en: 'Founding Engineer', 'pt-BR': 'Founding Engineer' },
		period: { start: '2025-08', end: '2025-10' },
		location: {
			en: 'Wilmington, Delaware, United States',
			'pt-BR': 'Wilmington, Delaware, Estados Unidos'
		},
		workMode: 'remote',
		summary: {
			en: "HappyLoop is a US AI startup building a B2B product that plugs into a company's business rules and its whole tech surface. I joined on a part-time contract as the second engineer, when only the CTO was writing code, and managed 2 people: a junior developer and one person from marketing.",
			'pt-BR':
				'A HappyLoop é uma startup de IA dos EUA que constrói um produto B2B integrado às regras de negócio e a todo o ambiente de tecnologia de uma empresa. Entrei como PJ, em meio período, como segundo engenheiro, quando só o CTO programava, e gerenciei 2 pessoas: um desenvolvedor júnior e uma pessoa do marketing.'
		},
		highlights: [
			{
				en: "Took the product from MVP prototype to production by keeping the CTO's AI core and rebuilding the infrastructure and agent orchestration around it.",
				'pt-BR':
					'Levei o produto do protótipo (MVP) à produção mantendo o núcleo de IA do CTO e reconstruindo a infraestrutura e a orquestração dos agentes ao redor dele.'
			},
			{
				en: 'Built the agent workflows as async graphs of steps with typed inputs and outputs, with structured LLM output and a knowledge graph for retrieval.',
				'pt-BR':
					'Construí os fluxos de agentes como grafos assíncronos de etapas com entrada e saída tipadas, com saída estruturada do LLM e um grafo de conhecimento para recuperar contexto.'
			},
			{
				en: 'Split dev, test and production on AWS, so the pipeline could change without experimenting on customers.',
				'pt-BR':
					'Separei dev, teste e produção na AWS, para o pipeline poder mudar sem fazer experimentos com os clientes.'
			},
			{
				en: 'Worked directly with the CTO to turn customer needs into product workflows.',
				'pt-BR':
					'Trabalhei direto com o CTO para transformar necessidades dos clientes em fluxos do produto.'
			}
		],
		stack: [
			'Python',
			'FastAPI',
			'Pydantic',
			'SQLModel',
			'instructor',
			'asyncio',
			'pytest',
			'PostgreSQL',
			'Neo4j',
			'React',
			'SvelteKit',
			'AWS',
			'Docker',
			'GitHub Actions'
		]
	},
	{
		key: 'febrafar',
		company: 'Febrafar',
		companyLogo: {
			file: 'logos/febrafar.png',
			alt: { en: 'Febrafar logo', 'pt-BR': 'Logo da Febrafar' }
		},
		title: { en: 'Front-End Engineer', 'pt-BR': 'Engenheiro Front-End' },
		period: { start: '2024-04', end: '2025-06' },
		location: { en: 'Brazil', 'pt-BR': 'Brasil' },
		workMode: 'remote',
		summary: {
			en: 'Febrafar is a federation of 18,000+ Brazilian pharmacies that offers its members data and technology products. In a cross-functional remote team, I built the B2B web portal its pharmacy network uses and worked on the front end of its app.',
			'pt-BR':
				'A Febrafar é uma federação com mais de 18.000 farmácias brasileiras que oferece produtos de dados e tecnologia aos associados. Num time remoto e multidisciplinar, construí o portal web B2B usado pela rede de farmácias e trabalhei no front-end do app.'
		},
		highlights: [
			{
				en: "Worked on the front end of the AI photo-validation flow, where pharmacies photograph product displays in the app and AI checks them, as told in Google Cloud's public case study.",
				'pt-BR':
					'Trabalhei no front-end do fluxo de validação de fotos com IA, em que as farmácias fotografam a exposição dos produtos no app e a IA confere, como conta o case público do Google Cloud.'
			},
			{
				en: "Cut the build time by 30%, which shortened the team's feedback loop.",
				'pt-BR': 'Reduzi o tempo de build em 30%, o que encurtou o ciclo de feedback do time.'
			},
			{
				en: 'Helped onboard the engineers who joined after me, walking them through the product and its business rules.',
				'pt-BR':
					'Ajudei no onboarding de quem entrou depois de mim, explicando o produto e as regras de negócio dele.'
			}
		],
		stack: ['SvelteKit', 'Svelte', 'Vue.js', 'TypeScript', 'Vite', 'Tailwind CSS', 'Node.js']
	},
	{
		key: 'gedae',
		company: 'GEDAE, UFPA',
		companyLogo: {
			file: 'logos/gedae.png',
			alt: { en: 'GEDAE logo', 'pt-BR': 'Logo do GEDAE' }
		},
		title: { en: 'Research Engineer', 'pt-BR': 'Engenheiro de Pesquisa' },
		period: { start: '2023-01', end: '2024-06' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'hybrid',
		summary: {
			en: "GEDAE is UFPA's research group on alternative energy, and it operates a photovoltaic DC nanogrid for an off-grid riverside community on Ilha das Onças, in Barcarena. On a part-time funded research scholarship, my task was an AI decision-support app for the people who run that grid.",
			'pt-BR':
				'O GEDAE é o grupo de estudos em alternativas energéticas da UFPA e opera uma nanorrede solar em corrente contínua para uma comunidade ribeirinha isolada na Ilha das Onças, em Barcarena. Com bolsa de pesquisa, em meio período, minha tarefa era um app de apoio à decisão com IA para quem opera essa rede.'
		},
		highlights: [
			{
				en: "Trained deep-learning models that classify the grid's operating scenarios and served them behind an API.",
				'pt-BR':
					'Treinei modelos de deep learning que classificam os cenários de operação da rede e os servi por trás de uma API.'
			},
			{
				en: 'Turned those classifications into recommended actions that non-technical operators in the field could follow, on a monitoring screen built for phones.',
				'pt-BR':
					'Transformei essas classificações em ações recomendadas que operadores de campo sem formação técnica conseguiam seguir, numa tela de monitoramento pensada para o celular.'
			},
			{
				en: 'What stayed with me: a model output becomes a product only when someone in the field can act on it.',
				'pt-BR':
					'O que ficou comigo: a saída de um modelo só vira produto quando alguém no campo consegue agir com ela.'
			}
		],
		stack: [
			'Python',
			'TensorFlow',
			'Keras',
			'FastAPI',
			'SvelteKit',
			'TypeScript',
			'Capacitor',
			'PocketBase',
			'Docker'
		]
	},
	{
		key: 'encibra',
		company: 'ENCIBRA',
		companyLogo: {
			file: 'logos/encibra.png',
			alt: { en: 'ENCIBRA logo', 'pt-BR': 'Logo da ENCIBRA' }
		},
		title: { en: 'Full-Stack Engineer', 'pt-BR': 'Engenheiro Full-Stack' },
		period: { start: '2024-02', end: '2024-04' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'onsite',
		summary: {
			en: 'ENCIBRA S.A. is a Brazilian engineering studies and design firm. At its Belém office, I built web features and APIs for its corporate engineering projects.',
			'pt-BR':
				'A ENCIBRA S.A. é uma empresa brasileira de estudos e projetos de engenharia. No escritório de Belém, desenvolvi features web e APIs para os projetos corporativos de engenharia da empresa.'
		},
		highlights: [
			{
				en: 'Built a billing system from scratch.',
				'pt-BR': 'Construí um sistema de faturamento do zero.'
			},
			{
				en: 'Designed the REST APIs and the integrations between front end and back end for those projects.',
				'pt-BR': 'Projetei as APIs REST e as integrações entre front e back desses projetos.'
			}
		],
		stack: ['Next.js', 'React', 'TypeScript', 'NestJS', 'TypeORM', 'Go', 'AWS', 'Docker']
	},
	{
		key: 'cotic',
		company: 'COTIC PROEG, UFPA',
		companyLogo: {
			file: 'logos/cotic.png',
			alt: { en: 'COTIC PROEG logo', 'pt-BR': 'Logo da COTIC PROEG' }
		},
		title: { en: 'Full-Stack Engineer', 'pt-BR': 'Engenheiro Full-Stack' },
		period: { start: '2023-11', end: '2024-02' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'onsite',
		summary: {
			en: "COTIC is the IT team of PROEG, UFPA's undergraduate teaching office. As a full-stack intern, I maintained and modernized the university-wide system for course pedagogical projects.",
			'pt-BR':
				'A COTIC é a equipe de TI da PROEG, a pró-reitoria de graduação da UFPA. Como estagiário full-stack, mantive e modernizei o sistema de projetos pedagógicos de curso usado pela universidade inteira.'
		},
		highlights: [
			{
				en: 'Fixed critical bugs in the legacy system and supported its deploy pipeline.',
				'pt-BR': 'Corrigi bugs críticos no sistema legado e dei suporte ao pipeline de deploy dele.'
			}
		],
		stack: ['PHP', 'Laravel', 'MySQL', 'JavaScript', 'HTML', 'CSS', 'Docker']
	},
	{
		key: 'gaspar-vianna',
		company: 'Fundação Hospital de Clínicas Gaspar Vianna',
		companyLogo: null,
		title: {
			en: 'IT Support and Internal Tooling',
			'pt-BR': 'Suporte de TI e Ferramentas Internas'
		},
		period: { start: '2023-06', end: '2023-10' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'onsite',
		summary: {
			en: "Gaspar Vianna is a hospital foundation in Belém. As an intern, I supported the hospital's systems and built internal tools for its clinical and administrative teams.",
			'pt-BR':
				'A Fundação Hospital de Clínicas Gaspar Vianna é uma fundação hospitalar em Belém. Como estagiário, dei suporte aos sistemas do hospital e criei ferramentas internas para as equipes clínicas e administrativas.'
		},
		highlights: [
			{
				en: 'Built PDF reporting tools and automations that replaced manual clinical and administrative workflows.',
				'pt-BR':
					'Criei ferramentas de relatório em PDF e automações que substituíram fluxos clínicos e administrativos manuais.'
			},
			{
				en: "Wrote and tuned complex queries on the hospital's database and helped set up server and database monitoring.",
				'pt-BR':
					'Escrevi e ajustei queries complexas no banco de dados do hospital e ajudei a montar o monitoramento de servidores e banco.'
			}
		],
		stack: ['Python', 'Oracle Database', 'SQL', 'Prometheus', 'Grafana']
	},
	{
		key: 'ctic-csirt',
		company: 'CTIC-CSIRT, UFPA',
		companyLogo: {
			file: 'logos/ufpa.png',
			alt: { en: 'UFPA logo', 'pt-BR': 'Logo da UFPA' }
		},
		title: { en: 'Security Intern', 'pt-BR': 'Estagiário de Segurança' },
		period: { start: '2021-07', end: '2022-03' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'onsite',
		summary: {
			en: "CTIC is UFPA's IT center, and its CSIRT handles the university's security incidents. As a security intern, I worked on incident triage and on the servers behind the university's hardened security layer.",
			'pt-BR':
				'O CTIC é o centro de TI da UFPA, e o CSIRT dele cuida dos incidentes de segurança da universidade. Como estagiário de segurança, atuei na triagem de incidentes e nos servidores protegidos pela camada de segurança com hardening da universidade.'
		},
		highlights: [
			{
				en: 'Triaged and responded to security incidents, with SIEM monitoring and vulnerability analysis.',
				'pt-BR':
					'Fiz triagem e resposta a incidentes de segurança, com monitoramento em SIEM e análise de vulnerabilidades.'
			},
			{
				en: 'Administered and monitored Linux servers and scripted the routine operational checks.',
				'pt-BR':
					'Administrei e monitorei servidores Linux e automatizei com scripts as verificações operacionais de rotina.'
			}
		],
		stack: ['Linux', 'Shell script', 'Python', 'SSH']
	},
	{
		key: 'proex',
		company: 'Proex, UFPA',
		companyLogo: {
			file: 'logos/ufpa.png',
			alt: { en: 'UFPA logo', 'pt-BR': 'Logo da UFPA' }
		},
		title: { en: 'Research Assistant', 'pt-BR': 'Assistente de Pesquisa' },
		period: { start: '2021-03', end: '2021-06' },
		location: { en: 'Belém, Brazil', 'pt-BR': 'Belém, Brasil' },
		workMode: 'hybrid',
		summary: {
			en: "Proex is UFPA's outreach office. As a part-time research assistant, I applied data science to a data-mining research project and the community training around it.",
			'pt-BR':
				'A Proex é a pró-reitoria de extensão da UFPA. Como assistente de pesquisa em meio período, apliquei ciência de dados em uma pesquisa de mineração de dados e nas capacitações para a comunidade ligadas a ela.'
		},
		highlights: [
			{
				en: 'Processed program data into reports for coordinators and ran the modeling experiments behind the research.',
				'pt-BR':
					'Transformei dados do programa em relatórios para os coordenadores e rodei os experimentos de modelagem da pesquisa.'
			}
		],
		stack: ['Python', 'pandas', 'scikit-learn', 'Jupyter']
	}
] satisfies ExperienceContent[];
