import type { EducationContent } from './types.ts';

export default [
	{
		institution: 'Universidade Federal do Pará (UFPA)',
		degree: { en: 'Bachelor of Science (B.Sc.)', 'pt-BR': 'Bacharelado' },
		field: { en: 'Computer Engineering', 'pt-BR': 'Engenharia da Computação' },
		period: { start: '2019-01', end: '2023-12' },
		description: {
			en: 'Hands-on work across software engineering, machine learning, energy systems and embedded monitoring. I\'m the corresponding author of "IoT-based indoor access control and monitoring", International Journal of Sensor Networks 38(4), 2022, published under the name Micael Fernandes: https://doi.org/10.1504/IJSNET.2022.122579. Its hardware prototypes are my 2021 Arduino builds: a temperature and people counter, and a heart-rate monitor.',
			'pt-BR':
				'Formação com projetos práticos em engenharia de software, machine learning, sistemas de energia e monitoramento embarcado. Sou autor correspondente de "IoT-based indoor access control and monitoring", International Journal of Sensor Networks 38(4), 2022, publicado com o nome Micael Fernandes: https://doi.org/10.1504/IJSNET.2022.122579. Os protótipos de hardware do artigo são meus projetos com Arduino de 2021: um medidor de temperatura com contador de pessoas e um monitor de batimentos cardíacos.'
		}
	}
] satisfies EducationContent[];
