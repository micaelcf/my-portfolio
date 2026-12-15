import type { SkillGroupContent } from './types.ts';

export default [
	{
		name: { en: 'Languages', 'pt-BR': 'Linguagens' },
		skills: ['TypeScript', 'Go', 'Python', 'JavaScript', 'SQL', 'PHP', 'C++ (Arduino)']
	},
	{
		name: { en: 'Front end', 'pt-BR': 'Front-end' },
		skills: [
			'Vue 3',
			'Nuxt',
			'Nuxt UI',
			'Pinia',
			'Svelte 5',
			'SvelteKit',
			'React 19',
			'Next.js',
			'TanStack Start',
			'TanStack Query',
			'TanStack Form',
			'Tailwind CSS',
			'Radix UI',
			'shadcn-vue',
			'Melt UI',
			'UnoCSS',
			'ECharts',
			'Three.js',
			'Threlte',
			'WebGL',
			'anime.js',
			'GSAP',
			'Capacitor',
			'PWA'
		]
	},
	{
		name: { en: 'Back end', 'pt-BR': 'Back-end' },
		skills: [
			'Go (Fiber)',
			'Node.js',
			'Bun',
			'Elysia',
			'Hono',
			'NestJS',
			'Fastify',
			'FastAPI',
			'Laravel',
			'REST',
			'gRPC',
			'SSE',
			'WebSockets',
			'Socket.IO',
			'better-auth',
			'OAuth 2.1',
			'OIDC',
			'Logto',
			'Cerbos',
			'Kong',
			'Clean Architecture',
			'Hexagonal Architecture'
		]
	},
	{
		name: { en: 'Data and messaging', 'pt-BR': 'Dados e mensageria' },
		skills: [
			'PostgreSQL',
			'MySQL',
			'ClickHouse',
			'Redis',
			'Dragonfly',
			'Oracle Database',
			'SQLite',
			'libSQL',
			'MongoDB',
			'ArangoDB',
			'Neo4j',
			'pgvector',
			'PocketBase',
			'Supabase',
			'sqlc',
			'Drizzle',
			'Prisma',
			'TypeORM',
			'MikroORM',
			'SQLModel',
			'BullMQ',
			'pg-boss',
			'RabbitMQ',
			'Kafka',
			'Transactional outbox'
		]
	},
	{
		name: { en: 'Cloud and operations', 'pt-BR': 'Cloud e operação' },
		skills: [
			'Docker',
			'Podman',
			'AWS',
			'Google Cloud',
			'Cloudflare Pages',
			'Vercel',
			'Caddy',
			'HAProxy',
			'MinIO',
			'Gotenberg',
			'GitLab CI',
			'GitHub Actions',
			'Prometheus',
			'Grafana',
			'Vector',
			'pino',
			'Linux'
		]
	},
	{
		name: { en: 'Testing and quality', 'pt-BR': 'Testes e qualidade' },
		skills: [
			'Vitest',
			'Playwright',
			'Testcontainers',
			'fast-check',
			'Ginkgo',
			'pytest',
			'Jest',
			'Cypress',
			'Lighthouse',
			'Load testing',
			'Code review'
		]
	},
	{
		name: { en: 'AI and machine learning', 'pt-BR': 'IA e machine learning' },
		skills: [
			'LLM agent workflows',
			'MCP servers',
			'Claude Code',
			'omp',
			'Vercel AI SDK',
			'instructor',
			'Gemini',
			'OpenRouter',
			'TensorFlow',
			'Keras',
			'scikit-learn',
			'pandas',
			'NumPy',
			'Jupyter'
		]
	},
	{
		name: { en: 'Product and process', 'pt-BR': 'Produto e processo' },
		skills: [
			'Product discovery',
			'PRDs',
			'RFCs',
			'ADRs',
			'Spec-driven development',
			'Prototyping',
			'Billing systems',
			'Figma',
			'Jira',
			'Scrum',
			'Kanban'
		]
	}
] satisfies SkillGroupContent[];
