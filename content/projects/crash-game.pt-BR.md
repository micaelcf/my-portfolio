## Contexto

Crash é um jogo de cassino multiplayer bem simples. Todo mundo aposta, um multiplicador sobe a partir de 1.00x e você saca antes de a rodada estourar. Sacou um milissegundo atrasado, a casa fica com a aposta.

Simples de jogar, difícil de construir direito. O jogador precisa confiar em duas coisas: o ponto de estouro não foi escolhido depois das apostas, e o dinheiro está sempre certo. Construí tudo sozinho em uma semana, com 110 commits entre 15 e 22 de maio de 2026.

## O problema, na prática

- **A justiça tem que ser comprovável** pelo jogador, para qualquer rodada passada, sem confiar no servidor.
- **A carteira vive num serviço próprio.** Cada aposta debita e cada vitória credita atravessando a rede, e mensagem se perde ou chega duas vezes. A carteira nunca pode debitar em dobro nem perder um crédito.
- **A curva tem que parecer suave** em todos os clientes ao mesmo tempo, mesmo com oscilação no WebSocket e a thread principal ocupada.
- **Qualquer pessoa tem que conseguir rodar** com um comando, provedor de identidade incluído.

## O que eu fiz, e por quê

### Provably fair: cadeia de hashes com commit e reveal

As seeds das rodadas saem de uma cadeia SHA-256 construída de trás para frente a partir de uma seed final aleatória. Antes de abrir as apostas, o servidor publica o compromisso da rodada, `sha256(serverSeed)`. Depois do estouro ele revela a seed, e qualquer um confere contra o compromisso.

O ponto de estouro em si vem de um HMAC, com 1% de vantagem da casa:

```ts
const h = parseInt(hmacSha256(serverSeed, clientSeed).slice(0, 13), 16); // 52 bits
const crash = Math.max(1, Math.floor((100 * 2 ** 52 - h) / (2 ** 52 - h)) / 100);
```

A interface tem um painel de verificação e um popover "mostre a conta", então o jogador recalcula qualquer rodada passada no próprio navegador. Um teste unitário reproduz a cadeia de hashes de ponta a ponta e recalcula um ponto de estouro conhecido a partir das seeds.

### Outbox e inbox, para a carteira nunca debitar em dobro

O caminho ingênuo é atualizar a linha e depois publicar. Se o processo cai entre as duas coisas, a linha mudou e a mensagem nunca saiu. Confirmar no recebimento tem o problema inverso: uma mensagem reentregue é aplicada duas vezes.

Por isso os dois serviços usam um **outbox transacional**: o evento é gravado na mesma transação do Postgres que a mudança de estado, e um relay esvazia o outbox no RabbitMQ. Do lado de quem consome, um **inbox** registra o ID de cada mensagem dentro da transação de negócio, então uma entrega duplicada não faz nada. Mensagem que falha vai para uma dead-letter exchange.

Uma aposta passa por ele assim:

1. O serviço de games salva a aposta como `PENDING` com um evento `bet.placed`, numa transação só.
2. O serviço de wallets consome, confere o inbox, debita e grava `wallet.debited` no próprio outbox.
3. Games consome isso, confere o inbox dele e confirma a aposta. Se o débito falha, a aposta é cancelada.

São mais peças do que confirmar no recebimento. Com dinheiro no meio, vale a pena. O caminho entre os serviços roda em testes E2E contra RabbitMQ e Postgres reais, via Testcontainers.

### Dinheiro em centavos BIGINT

Não existe ponto flutuante em lugar nenhum do caminho do dinheiro. As carteiras guardam centavos em `BIGINT` e fazem as contas com big.js, e a formatação só acontece na borda da interface.

### O multiplicador é projetado no cliente

Mandar cada tick do multiplicador pelo WebSocket amarra a animação à oscilação da rede, às pausas de GC e ao ritmo de render do React.

Em vez disso, o servidor emite `round.started` uma vez, com o horário de início e uma taxa de crescimento `k`. Cada cliente desenha a curva com `requestAnimationFrame` e o relógio local, usando `m(t) = e^(k·Δt)`. Um `round.tick` periódico corrige o desvio, e o `round.crashed` traz o valor final exato junto com os dados de verificação. Um cliente que entra no meio da rodada recupera o multiplicador certo sem esperar um tick. O tradeoff: um relógio muito desajustado desvia um pouco entre os ticks.

### Autenticação no gateway

O Kong fica na frente dos dois serviços e valida o JWT contra o JWKS do provedor de identidade antes de repassar qualquer coisa, com rate limit de 120 requisições por minuto. Para o OIDC (authorization code com PKCE) escolhi o Logto no lugar do Keycloak, por causa da API de gestão mais limpa e do bootstrap que dá para semear por script. Trocar de provedor é questão de configuração, já que só o contrato público de discovery fica fixado.

### O backend é dono do contrato

Os DTOs do NestJS geram uma spec OpenAPI por serviço, e o Orval transforma isso em hooks tipados do TanStack Query para o frontend. Adicionar um campo é uma mudança no backend mais um `bun run codegen`. Os payloads do Socket.IO não cabem no OpenAPI, então ficam num pacote pequeno de contratos escrito à mão.

### Observabilidade desde o primeiro boot

O Prometheus coleta métricas dos dois serviços, e o Grafana já sobe com um dashboard pronto: retorno ao jogador, volume de apostas, latência do WebSocket e atraso de publicação do outbox.

## Resultado

- 2 serviços NestJS sobre Fastify, frontend em TanStack Start, Kong, Logto, RabbitMQ, Postgres, Prometheus e Grafana, tudo subindo com `bun run docker:up`. O comando também semeia o Logto com o app, o recurso de API e um jogador de demonstração.
- 43 arquivos de spec e teste: ciclo de vida da rodada, conta do saque, determinismo do provably fair, débito e crédito, o consumidor idempotente e o fluxo entre serviços.
- Cenários E2E determinísticos a partir de uma tabela de seeds pré-calculada, como uma rodada que estoura em exatamente 1.50x.
- CI no GitHub Actions rodando lint, checagem de tipos e testes unitários a cada push.
- Feed de apostas ao vivo, histórico de rodadas, ranking de 24h e 7 dias, e 2 janelas do navegador sincronizadas na mesma rodada.

Roda localmente. Não tem deploy público.

## O que eu levaria adiante

- Se o dinheiro atravessa a fronteira entre serviços, outbox e inbox são obrigatórios.
- Mande a fórmula uma vez e deixe o cliente fazer a conta. Os ticks servem só para corrigir o desvio.
- Faça da justiça algo que o jogador confere no navegador, para qualquer rodada.
