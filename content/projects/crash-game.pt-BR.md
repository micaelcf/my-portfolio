O Crash Game é um jogo de cassino multiplayer que construí sozinho em cinco dias com agentes de código, em que o jogador precisa confiar que o ponto de crash não foi escolhido depois das apostas e que o saldo fecha a cada aposta e ganho. O servidor publica o hash SHA-256 da seed de cada rodada antes das apostas abrirem, e qualquer jogador recalcula no navegador o ponto de crash de uma rodada passada depois do reveal. A carteira recebe apostas e ganhos por um outbox transacional e um inbox indexado pelo id da mensagem, então uma mensagem repetida mexe no dinheiro uma vez só. Roda local com um comando, não está publicado e tem 197 testes unitários.

Construí o jogo sozinho em cinco dias, em maio de 2026, com agentes de código fazendo a maior parte da digitação, e voltei dois dias depois para refatorar o client da API. O motor do jogo, a carteira, o frontend, a infra e todas as decisões sobre como essas partes conversam são meus. Revisando o código para escrever esta página, achei falhas que tinham passado por mim, então o fim dela é a lista do que eu corrigiria agora.

Em cada rodada, todo mundo aposta numa janela curta, um multiplicador começa a subir a partir de 1,00x, e cada jogador faz o cash-out quando quiser. Em algum momento a rodada estoura, e quem ainda está dentro perde a aposta.

## Como uma rodada funciona

As regras do projeto eram curtas. Dinheiro é centavo inteiro e nunca float, uma aposta vai de 1,00 a 1.000,00, o WebSocket só fala do servidor para o cliente, e a stack inteira sobe com `bun run docker:up`, provedor de identidade incluído. O desenho também já estava definido: dois serviços NestJS, games e wallets, atrás do Kong, com o RabbitMQ entre eles e um Postgres para cada um.

Uma rodada tem três fases. As apostas duram 10 segundos, o multiplicador voa até o ponto de crash, e 3 segundos depois abre uma rodada nova. Cada fase manda um evento para os navegadores, e quase todo este artigo é sobre o que vai dentro desses eventos.

```diagram wide Cada fase manda um evento: o commitment antes das apostas, a fórmula quando o multiplicador sobe, a seed depois do crash
<svg viewBox="0 0 720 310">
  <title>O ciclo da rodada e o que cada fase avisa aos navegadores</title>
  <edge d="M164 90 H192" packet="1.6"/>
  <edge d="M352 90 H380" packet="1.6" delay="0.5"/>
  <edge d="M540 90 H568" packet="1.6" delay="1"/>
  <edge d="M642 40 V16 H86 V36" class="dash" label="nova seed, novo commitment" lx="364" ly="16"/>
  <edge d="M86 140 V226" class="c1" packet="2" label="commitment" lx="86" ly="183"/>
  <edge d="M274 140 V226" class="c1" packet="2" delay="0.6" label="início + k" lx="274" ly="183"/>
  <edge d="M462 140 V226" class="c1" packet="2" delay="1.2" label="seed + ponto de crash" lx="462" ly="183"/>
  <node x="8" y="40" w="156" h="100" icon="lock" label="Apostas" sub="10 s" class="c3"/>
  <node x="196" y="40" w="156" h="100" icon="rocket" label="Voando" sub="até o ponto de crash" class="accent"/>
  <node x="384" y="40" w="156" h="100" icon="fire" label="Crash" sub="seed revelada" class="bad"/>
  <node x="572" y="40" w="140" h="100" icon="timer" label="Próxima rodada" sub="depois de 3 s" class="muted"/>
  <step n="1" x="22" y="40" class="c3"/>
  <step n="2" x="210" y="40"/>
  <step n="3" x="398" y="40" class="bad"/>
  <step n="4" x="586" y="40" class="muted"/>
  <node x="8" y="230" w="532" h="64" icon="browser" label="Todo navegador" sub="desenha a curva no próprio relógio e confere a rodada depois do crash" class="c1"/>
</svg>
```

## Commit-reveal: o ponto de crash existe antes da primeira aposta

Antes de abrir as apostas, o serviço de games sorteia uma server seed aleatória de 32 bytes e publica só o hash SHA-256 dela, o commitment. Os jogadores apostam com o commitment na tela, então o servidor não consegue trocar a seed depois sem o hash denunciar. Depois do crash ele revela a seed, e o ponto de crash sai de um HMAC dela:

```ts
const h = parseInt(hmacSha256(serverSeed, clientSeed).slice(0, 13), 16); // 52 bits
const crash = Math.max(1, Math.floor((100 * 2 ** 52 - h) / (2 ** 52 - h)) / 100);
```

É a fórmula padrão que os jogos de crash publicam, e eu usei do jeito que ela é. A vantagem da casa mora dentro dela: cerca de 1% das rodadas estoura em 1,00x, e para alvos de cash-out mais altos a vantagem chega perto de 1%. Uma página de verificação pega a seed revelada de qualquer rodada passada e recalcula o ponto de crash no navegador com WebCrypto. Os testes unitários conferem a fórmula contra 10 pontos de crash pré-calculados, de 1,00x a 100x, e checam que a taxa de estouro imediato em 5.000 seeds fica entre 0,5% e 2%.

```chart Metade das rodadas chega a 2x e mais ou menos uma em cem chega a 100x, e a fórmula define isso antes de qualquer aposta
title: Chance de uma rodada chegar ao multiplicador
unit: %
1,01x | 99
1,5x | 66,4
2x | 49,7 | accent
10x | 9,9
100x | 0,99
```

O meu desenho ia um passo além do que foi para o código. Eu queria que as seeds viessem de uma cadeia SHA-256 consumida de trás para frente, para o jogador conseguir checar que todas as seeds futuras estavam fixadas desde o começo, e o gerador está lá, com os testes passando. Só que a produção nunca foi ligada nele. Cada rodada ainda usa uma seed aleatória independente, e o servidor guarda essa seed só em memória até a revelação, então um restart no meio da rodada perde ela.

## Um outbox transacional, porque o dinheiro atravessa a rede duas vezes

Toda aposta debita uma carteira que mora no outro serviço, e todo ganho credita nela. O jeito óbvio é atualizar a linha e depois publicar o evento. Por que isso não segura? Porque se o processo morre entre as duas coisas, a linha mudou e o evento nunca saiu. Dar ack no recebimento tem o problema espelhado: uma mensagem entregue duas vezes é aplicada duas vezes, e numa carteira isso é débito em dobro.

Então os dois serviços gravam os eventos num outbox transacional, na mesma transação do Postgres que muda o estado. Um relay lê o outbox a cada 500 ms e publica até 100 eventos por lote, com o id da linha do outbox como message id. Do lado que recebe, um inbox registra cada message id dentro da transação de negócio, então uma segunda entrega encontra o id já gravado e não faz nada, mesmo quando é o relay publicando de novo depois de cair.

```diagram wide A aposta e o débito fazem commit junto com o evento, e uma mensagem repetida para no inbox
<svg viewBox="0 0 720 330">
  <title>Uma aposta indo de games para wallets e voltando por outbox, RabbitMQ e inbox</title>
  <edge d="M96 150 C110 150 106 88 120 88" class="c1" packet="2"/>
  <edge d="M312 88 C334 88 330 140 346 140" class="c1" packet="2" delay="0.5"/>
  <edge d="M452 140 C470 140 466 88 486 88" class="c1" packet="2" delay="1"/>
  <edge d="M595 120 V198" class="c2" packet="2" delay="1.5"/>
  <edge d="M486 232 C466 232 470 180 454 180" class="c2" packet="2" delay="2"/>
  <edge d="M346 180 C330 180 330 232 314 232" class="c2" packet="2" delay="2.5"/>
  <edge d="M122 232 C106 232 110 190 98 190" class="accent"/>
  <node x="8" y="112" w="88" h="96" icon="user" label="Jogador" sub="navegador" class="muted"/>
  <group x="112" y="28" w="210" h="264" label="games" icon="server" class="c1"/>
  <node x="122" y="56" w="190" h="64" icon="database" label="Aposta PENDING" sub="+ bet.placed, uma TX" class="c1"/>
  <node x="122" y="200" w="190" h="64" icon="check" label="Confirma a aposta" sub="depois do inbox" class="c1"/>
  <node x="348" y="112" w="104" h="96" icon="send" label="RabbitMQ" sub="exchange topic" class="c3"/>
  <group x="478" y="28" w="234" h="264" label="wallets" icon="wallet" class="c2"/>
  <node x="488" y="56" w="214" h="64" icon="inbox" label="Checa o inbox" sub="id já visto? ignora" class="c2"/>
  <node x="488" y="200" w="214" h="64" icon="coin" label="Debita a carteira" sub="+ wallet.debited, uma TX" class="c2"/>
  <step n="1" x="122" y="56" class="c1"/>
  <step n="2" x="488" y="56" class="c2"/>
  <step n="3" x="488" y="200" class="c2"/>
  <step n="4" x="122" y="200" class="c1"/>
  <text x="360" y="318" class="sm mid muted">Cada relay lê o outbox a cada 500 ms, 100 eventos por lote, e manda o id da linha como message id.</text>
</svg>
```

Um débito que falha grava `wallet.debit_failed` no lugar, e o games cancela a aposta. O cash-out faz o mesmo caminho ao contrário, com um crédito. Com dois relays a 500 ms, uma aposta confirma em mais ou menos um segundo, dentro de uma janela de 10 segundos. Os saldos são centavos em BIGINT e toda a aritmética é BigInt nativo: o pagamento é a aposta vezes o multiplicador em centésimos inteiros, dividido por 100. O único float é o `Math.exp` por trás do multiplicador, arredondado para baixo em centésimos antes de encostar no dinheiro.

Teve uma regra que eu precisei decidir no meio do build: e se o `wallet.debited` chega depois que a rodada já estourou? O dinheiro já saiu, então a aposta fica confirmada e só o dono dela vê um aviso.

## O bug que os meus próprios testes esconderam

Apostas ficavam PENDING para sempre. O serviço de wallets perdia o id da aposta entre o `bet.placed` e o `wallet.debited`, então o games procurava uma aposta com id undefined, não achava nada e nunca confirmava. A suíte E2E do games ficou verde o tempo todo, porque ela não rodava o serviço de wallets: publicava um `wallet.debited` falso com o id certo já dentro. Eu só vi o bug jogando no frontend de verdade.

```diagram wide A suíte simulava o outro serviço, então testava a minha simulação: o wallets de verdade perdia o id da aposta
<svg viewBox="0 0 720 300">
  <title>Antes e depois da correção do id da aposta</title>
  <text x="8" y="24" class="caps muted">suíte E2E do games</text>
  <text x="8" y="120" class="caps bad">app real, antes da correção</text>
  <text x="8" y="216" class="caps ok">app real, depois da correção</text>
  <edge d="M220 62 H252" class="warn"/>
  <edge d="M466 62 H498" class="warn"/>
  <edge d="M220 158 H252" class="bad" packet="1.6"/>
  <edge d="M466 158 H498" class="bad" packet="1.6" delay="0.8"/>
  <edge d="M220 254 H252" class="ok" packet="1.6"/>
  <edge d="M466 254 H498" class="ok" packet="1.6" delay="0.8"/>
  <node x="8" y="34" w="212" h="56" icon="test" label="wallet.debited falso" sub="publicado pelo teste" class="warn"/>
  <node x="254" y="34" w="212" h="56" icon="inbox" label="games consome" sub="com o id certo" class="warn"/>
  <node x="500" y="34" w="212" h="56" icon="check" label="Aposta confirmada" sub="a suíte fica verde" class="warn"/>
  <node x="8" y="130" w="212" h="56" icon="wallet" label="wallets debita" sub="perde o id da aposta" class="bad"/>
  <node x="254" y="130" w="212" h="56" icon="search" label="games busca a aposta" sub="id: undefined" class="bad"/>
  <node x="500" y="130" w="212" h="56" icon="clock" label="Aposta fica PENDING" sub="carteira já debitada" class="bad"/>
  <node x="8" y="226" w="212" h="56" icon="wallet" label="Id no débito" sub="passado pelo comando" class="ok"/>
  <node x="254" y="226" w="212" h="56" icon="send" label="wallet.debited" sub="leva o id da aposta" class="ok"/>
  <node x="500" y="226" w="212" h="56" icon="check" label="Aposta confirmada" sub="com o id certo" class="ok"/>
</svg>
```

A correção passa o id da aposta pelo comando de débito até os dois eventos de resultado, e o wallets agora rejeita um `bet.placed` sem ele. O teste que teria pegado isso está escrito e marcado como skip: os dois serviços declaram tabelas de inbox e outbox com o mesmo nome, e o MikroORM v7 se recusa a subir os dois apps no mesmo processo. A suíte E2E de cada serviço roda contra Postgres e RabbitMQ de verdade e simula os eventos do outro serviço, que é exatamente onde esse bug morava.

## Cada navegador desenha a própria curva

Mandar o multiplicador quadro a quadro amarra a animação ao jitter da rede e ao ritmo de render. O servidor manda o `round.started` uma vez só, com o horário de início e uma taxa de crescimento k de 0,06 por segundo, e cada navegador desenha `m(t) = e^(k·t)` com `requestAnimationFrame` no próprio relógio. Nesse ritmo o 2x chega em 11,6 segundos e o 10x em 38,4. Um navegador que entra com a rodada voando pede a rodada atual e projeta a partir dos mesmos dois valores.

Não existe tick de correção, então um navegador com o relógio adiantado desenha a curva deslocada. Eu aceitei isso porque o servidor nunca confia no navegador: o cash-out é precificado no relógio do servidor, limitado ao ponto de crash.

## Logto, Kong e quatro mudanças de ideia

Escolhi o Logto em vez do Keycloak pela API de gerenciamento: o `docker:up` faz o seed do app, do recurso da API e de um jogador de demo, e grava o id do app na config do frontend. O Kong cuida do roteamento, do CORS, de um limite de 120 requisições por minuto por IP e do proxy do Socket.IO, então o gateway é a única porta de entrada. Ele não checa token; cada serviço valida a assinatura do JWT contra as chaves do Logto. O Grafana sobe com um dashboard de retorno ao jogador, ritmo de apostas, latência do WebSocket e atraso do outbox.

Mudei de ideia quatro vezes no caminho. O Express virou Fastify no meio do build. O Testcontainers deu lugar a um Postgres e um RabbitMQ compartilhados do compose, e as suítes pararam de subir um banco para cada arquivo de spec. No leaderboard eu quebrei a minha própria regra de "prefira o QueryBuilder" e escrevi SQL na mão, porque o MikroORM v7 recusava ordenar por um alias do select. E no dia da refatoração o Orval passou a gerar os hooks do TanStack Query do frontend a partir do OpenAPI de cada serviço, porque os contratos HTTP que eu escrevia na mão viviam se desencontrando do backend.

## Como eu trabalhei com os agentes

Dividi o trabalho entre um agente de backend e um agente de frontend, que se coordenavam por documentos de change request que eu revisava, do jeito que dois colegas passam trabalho um para o outro. Eu escrevia o plano de cada fase e travava as decisões nele, mantinha uma lista do que eles não podiam reabrir (Logto em vez de Keycloak, nada de plugin de JWT no Kong), deixei TDD como regra para dinheiro, casos de uso e a matemática das seeds, e fiz cada commit eu mesmo. O bug do PENDING passou por todos os testes deles, e eu só peguei jogando.

## O que eu corrigiria agora

- Os guards de autenticação ainda aceitam um header `x-mock-user-id` que eu adicionei para os testes E2E, e o Kong não remove ele, então qualquer pessoa passando pelo gateway consegue agir como qualquer usuário. Essa é a primeira correção, junto com checar o audience e o issuer do token, que hoje ninguém confere.
- Os consumers nunca dão ack nas mensagens. O inbox mantém o dinheiro certo, mas as filas guardam todas as mensagens e um restart do consumer reprocessa todas elas. A dead-letter exchange não tem fila ligada, então uma mensagem que falha some.
- A cadeia de hashes não está ligada, e a página de verificação mostra o commitment sem conferir o hash da seed revelada contra ele. Hoje o jogador precisa rodar o SHA-256 na mão para fechar a conta.
- O CI está vermelho. O pipeline roda lint, type check e testes unitários a cada push e falha desde 19 de maio, e os logs expiraram antes de eu olhar. Os 197 testes unitários passam local.
- Menores: nada no banco impede duas apostas do mesmo jogador na mesma rodada, o leaderboard ordena os ganhos como texto (então 9,00 pode ficar acima de 100,00), e uma aposta confirmada depois do crash nunca é liquidada como perdida.

Também não tem teste de carga ainda.

## O que eu levaria adiante

- Quando dinheiro atravessa a fronteira de um serviço, grave o evento junto com a mudança e deduplique por message id do outro lado, usando o id da linha do outbox como esse message id.
- Mande a fórmula uma vez e deixe o navegador desenhar, desde que o servidor precifique o cash-out.
- Um teste E2E que simula o serviço vizinho testa a simulação. Ou sobe o serviço de verdade, ou escreve qual bug ele não está pegando.
- Justiça comprovável só vale quando a página faz a conferência pelo jogador, commitment incluído.
