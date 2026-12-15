## Contexto

Uma cloud white-label brasileira vende máquinas virtuais por meio de MSPs, cada um com a própria marca. Tudo no painel, da criação de uma VM ao fechamento da fatura do mês, rodava numa única API Node.js que vinha crescendo havia dois anos.

Toda feature nova precisava passar por essa API. Então a primeira pergunta que eu peguei foi a que o time vivia fazendo em voz alta: esse backend é velho e caótico, e vale a pena reescrever?

## O problema

Auditei antes de ter opinião. O código em si estava bem: camadas consistentes, TypeScript strict, validação em todas as bordas. A dor estava no runtime.

- 374 endpoints HTTP em 60 routers, organizados por camada técnica. Uma mudança em billing mexia em cinco pastas.
- 17 crons rodando dentro do processo HTTP, sem lock e sem fila. Com duas réplicas, a fatura do dia 1 rodaria em dobro, então a API ficava presa a uma instância só.
- Preços e valores guardados em float.
- 204 arquivos de teste que mockavam o ORM. Eles provavam que o código chamava o mock, e quebrariam todos no dia em que o ORM mudasse.
- Duas pilhas de identidade paralelas, uma para a equipe interna e outra para os tenants. Cada correção de auth tinha de ser feita duas vezes.
- Runtime fora de suporte, nenhum log estruturado e um health check que nunca tocava o banco.

## Três caminhos

Levei três opções para o time, cada uma com seu pré-mortem.

| Caminho                                      | Tempo até entregar valor  | Pré-mortem                                                              |
| -------------------------------------------- | ------------------------- | ----------------------------------------------------------------------- |
| A. Modernizar no lugar                       | Semanas                   | "Um ano depois, continua o framework antigo, cheio de remendo."         |
| B. Reescrever tudo, com uma data de virada   | Trimestres                | "18 meses depois, o billing ainda não migrou e mantemos dois sistemas." |
| C. Strangler: uma API nova ao lado da antiga | Semanas para a plataforma | "O legado nunca morreu porque ninguém marcou a data."                   |

O A era o mais seguro, e mantinha as god classes e o auth duplicado. O B resolveria tudo se um dia terminasse, e um motor de billing cheio de invariantes sutis é justamente onde reescritas grandes empacam.

Escolhi o C, junto com o hardening barato do A no legado, porque a API antiga continuaria recebendo tráfego por meses de qualquer jeito.

## Decisões principais

**Conviver no mesmo banco.** A API nova atende `/api/v2`, o legado continua com `/api/v1`, os dois no mesmo MySQL. Os domínios migram um por vez, na ordem de valor e risco, com o billing por último. No começo, o ORM do legado era o dono do schema. Quando o lado novo passou a descrever todas as tabelas, transferi essa posse para ele, com migrations só aditivas enquanto a API antiga estiver no ar.

**Teste primeiro, contra banco de verdade.** Li os testes mockados do legado como especificação e nunca copiei nenhum. Cada comportamento portado ganhou o teste antes, contra MySQL real, com dublês só para sistemas externos. Um teste permanente falha se alguma rota legada ficar sem mapeamento: portada, mesclada ou removida com motivo escrito.

**Uma tabela de identidade.** Usuários internos e de tenants viraram uma única tabela `identity`, com tipo e papel. Os hashes de senha existentes são verificados do jeito que estão, então ninguém precisou trocar de senha quando o login mudou de lugar.

**Cada job tem exatamente um dono.** Os 17 crons viraram jobs de fila com id idempotente. Quais rodam é estado no banco, ligado e desligado numa página do backoffice. Um job entra no ar na API nova no mesmo release em que a flag dele é desligada na antiga, então nenhuma fatura roda duas vezes.

**Dinheiro é decimal, tempo é injetado.** Valores passam por um value object `Money` provado com testes de propriedade (rateios e cascatas sempre somam o total). O billing lê a hora de um relógio injetado, nunca direto do sistema.

**A stack, com os tradeoffs por escrito.** Bun, Elysia, Drizzle, better-auth e BullMQ sobre Dragonfly. Pesei Elysia contra Hono: o Elysia dá tipos de ponta a ponta e schemas de rota que geram o OpenAPI, enquanto o Hono tem comunidade maior e roda em qualquer runtime. Deixei a regra de negócio em módulos puros, para o framework só encostar na borda e continuar trocável. Para push do servidor ao cliente, escolhi SSE no lugar do Socket.IO e mantive WebSocket só onde precisa dos dois sentidos: o terminal e o console da VM.

No caminho, fechei vários pontos de exposição do legado e removi 32 rotas que nada chamava.

## Como foi construído

Agentes de IA trabalharam em paralelo, um por domínio, cada um contra um arquivo de paridade que mapeia o comportamento legado para o módulo novo. As decisões que eles não podiam tomar ficaram comigo: convivência em vez de virada, a stack, o Dragonfly, absorver o serviço de e-mail separado dentro da API, quais rotas apagar e onde valia gastar esforço com desempenho.

O resultado são 54 módulos agrupados em 10 contextos de negócio. No release de novembro de 2026, que colocou tudo isso no ar, fui autor de 722 dos 869 commits da base nova.

## Resultado

Medido numa máquina só, com dados sintéticos, mesmo banco e mesmas linhas dos dois lados, mediana de 3 rodadas:

| Métrica                                               | Legado    | API nova            |
| ----------------------------------------------------- | --------- | ------------------- |
| Vazão da leitura pública, 32 clientes, cache aquecido | 845 req/s | 4.322 req/s (5,1×)  |
| Lista autenticada, latência p50                       | 4,48 ms   | 2,17 ms (52% menor) |
| Boot até a primeira resposta                          | 1.129 ms  | 544 ms              |
| Memória após carga                                    | 390 MB    | 283 MB              |
| Variáveis de ambiente obrigatórias para subir         | 86        | 8                   |
| Dependências (prod + dev)                             | 63        | 24                  |
| Arquivos de teste com ORM mockado                     | 204       | 0                   |

> [!NOTE]
> O 5,1× vem de cache. Com o cache desligado, a vazão da leitura pública empata, e a da lista autenticada também (692 contra 683 req/s). Velocidade foi bônus aqui. O motivo para migrar era ter dinheiro confiável e liberdade para mexer no billing sem medo.

A API nova foi para produção no release de novembro de 2026. A antiga está depreciada e só recebe correção de bug enquanto os domínios restantes migram.

## O que eu levaria adiante

- **Audite antes de reescrever.** A nossa auditoria colocou a dor real em jobs, dinheiro e testes, e isso definiu a ordem da migração inteira.
- **Teste contra banco real é o que torna possível migrar billing.** Com mock, eu teria portado os bugs com toda a confiança.
- **Strangler precisa de data para desligar e de um teste que recusa rota sem mapeamento.** Sem os dois, você mantém dois sistemas para sempre.
