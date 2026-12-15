## Contexto

O produto é uma SaaS de segurança DNS vendida por MSPs, e ele registra cada consulta DNS que os dispositivos de um cliente fazem. Os MSPs usam esses dados para provar o próprio valor a cada cliente: ameaças bloqueadas, tráfego, quem está fazendo o quê.

Conduzi a reformulação dos relatórios. Eles saíram de exportações manuais, só em CSV, para relatórios agendados, com templates, em CSV e PDF, entregues por e-mail. A primeira versão trouxe três relatórios principais: ameaças em tempo real, resumo executivo e atividade por usuário. Nada disso adianta se os dashboards por trás caem com dados reais, então comecei por aí.

## O problema

As leituras dos relatórios e a listagem de logs consultavam direto o log bruto de consultas. Com o dataset de dev, tudo parecia bem. A dúvida era como se comportariam em escala de produção, então montei um teste de carga para descobrir.

- **1,5 bilhão de linhas** em 4 clientes sintéticos de uma mesma conta, ao longo de 30 dias. O maior cliente tinha 637 milhões de linhas.
- **Geração dentro do próprio banco**, com `INSERT … SELECT FROM numbers()`, a cerca de 1,2 milhão de linhas por segundo. As ferramentas que geravam do lado do cliente levariam umas 8 horas e produziam strings constantes, que comprimem muito melhor do que tráfego real.
- **Formato realista.** Domínios com distribuição zipfiana (65% de um pool de domínios populares, o resto numa cauda longa de subdomínios aleatórios), tráfego diurno em horário comercial com queda no fim de semana, usuários e dispositivos proporcionais ao tamanho real de cada cliente, bloqueios correlacionados com o método de bloqueio.
- **Limites de produção.** O mesmo teto de 10 GB de memória por query e o mesmo orçamento de 60 s para leituras interativas.

O veredito foi claro. A listagem de logs estourava a memória em qualquer janela maior que um dia, mais ou menos. Até o menor cliente falhava numa janela de 30 dias, então o problema não se limitava a um cliente gigante.

## O culpado

A query da listagem parecia inofensiva:

```sql
SELECT *, count() OVER () AS total
FROM dns_logs
WHERE client_id = ? AND timestamp BETWEEN ? AND ?
ORDER BY timestamp DESC
LIMIT 50
```

O `count() OVER ()` não tem partição, então o banco guarda em memória cada linha que bate com o filtro, com umas 28 colunas cada, só para carimbar o total em 50 delas. O `LIMIT` não consegue ser aplicado antes da janela. No cliente de 637 milhões de linhas, a query pediu 9,32 GiB e morreu no teto.

Subir o teto só muda o penhasco de lugar: materializar tudo dá uns 90 GiB, mais do que a máquina inteira. Um `count(*)` simples sobre as mesmas linhas levou 104 ms. A varredura era barata. Quem matava era a janela.

## Decisões-chave

**Famílias de materialized views organizadas por granularidade.** Uma view por relatório era exatamente a proliferação que eu queria evitar. Uma família é um rollup compartilhado (cliente, dia e poucas dimensões limitadas) que várias métricas de relatório leem. A primeira versão criou três: segurança e bloqueios, tráfego, e atividade por usuário e por dispositivo.

**A regra de cardinalidade.** Nunca usar domínio, nome consultado ou IP como chave de uma família. Essas colunas explodem o rollup e transformam o agregado de volta numa tabela bruta. O detalhamento por domínio continua no dado bruto, limitado por janela e filtro.

**Retenção em dois níveis.** O log bruto vive 90 dias, o que deixa a privacidade como padrão. Os agregados vivem 18 meses, porque não carregam dado pessoal linha a linha. A trilha de compliance é arquivada por uma exportação agendada antes do expurgo, então o pipeline de exportação também vira o arquivo. Views não capturam histórico sozinhas, então cada família recebe backfill no deploy.

**Cursor sem total.** Nas três leituras mais pesadas, troquei páginas com offset e o total da janela por um cursor opaco de mão dupla. A listagem de logs ganhou keyset de verdade em `(timestamp, fingerprint)`, e o ranking de atividade e o relatório de custo por perfil ganharam cursores sem contagem. A UI fica com Anterior e Próximo e perde o "página 7 de N" e o salto direto para uma página. Em troca, a memória da listagem passa a depender só do tamanho da página.

**Janela grande demais é recusada.** Depois limitei toda janela de relatório interativo a 30 dias. Um pedido de 90 dias recebe erro, porque quem pediu 90 dias nunca pode receber 30 dias de dados com o rótulo de 90.

## Resultado

Todos os números vêm desse teste de carga, no cliente de 637 milhões de linhas, com cache quente:

| Leitura agregada                 | Log bruto | Família de views |     Linhas lidas | Ganho |
| -------------------------------- | --------: | ---------------: | ---------------: | ----: |
| Tráfego diário, 30 dias          |    1,10 s |          0,013 s |     637 mi → 120 |  ~84× |
| Top 10 categorias bloqueadas     |    0,51 s |          0,006 s | 637 mi → 126 mil |  ~85× |
| Ranking de atividade por usuário |    21,4 s |           1,85 s |   637 mi → 5.970 |  ~11× |

As leituras nas views ficaram praticamente estáveis, entre 0,09 s e 1,85 s, qualquer que fosse o tamanho do cliente. A leitura no bruto cresce em linha com o volume, então a diferença só aumenta conforme os clientes crescem.

Na listagem, a query que morria em 9,32 GiB voltou em 0,366 s com teto de 2,5 GB, usando keyset.

> [!NOTE]
> Recuei com o keyset em um endpoint. O cursor foi para produção no ranking de atividade por usuário e no relatório de custo por perfil. Na listagem de logs do cliente, a página mais acessada do app, restaurei a paginação com offset no dia seguinte para manter essa página igual na release. Preferi uma release menor em que eu confiava a uma maior que eu não conseguia tirar todo o risco. O keyset ficou onde se pagava.

A plataforma foi para produção em agosto de 2026: 18 endpoints de relatório, agendamento com três modos de escopo, entrega por e-mail com links assinados de curta duração e PDFs renderizados a partir dos mesmos componentes de relatório que o app usa.

## O que eu levaria adiante

- Monte o teste de carga antes da discussão de arquitetura. Com 1,5 bilhão de linhas na mesa, os números defenderam as views sozinhos.
- `LIMIT` não salva você de uma window function sem partição. Olhe o que o banco precisa guardar em memória.
- Entregar menos de propósito também é resultado de engenharia. Mantive onde se pagava e recuei onde o risco não valia.
