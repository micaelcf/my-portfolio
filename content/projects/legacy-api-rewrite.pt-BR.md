A Vituax, a cloud white-label da Starti, vende máquinas virtuais através de MSPs, e quase tudo no painel passava por uma API Node.js de 374 rotas, com dois anos de crescimento, que só podia rodar em uma instância. Refiz como uma API nova rodando ao lado da legada, no mesmo banco MySQL, com um teste que falha em qualquer rota legada sem mapeamento e um dono para cada um dos 17 jobs agendados. Ela foi para produção com os MSPs 36 dias depois do primeiro commit. Num benchmark numa máquina só, a leitura pública foi de 845 requisições por segundo na API legada para 4.322 na nova com cache quente, umas 5×, e com o cache desligado as duas empatam.

Cada MSP (managed service provider, a empresa de TI que cuida da infraestrutura dos clientes dela) revende essas VMs com a própria marca. Quase tudo no painel, de criar uma VM a fechar a fatura do mês, passava por uma API Node.js que vinha crescendo havia dois anos, mais um pequeno serviço de e-mail. Essa API só podia rodar em uma instância, porque os 17 jobs agendados viviam dentro do processo HTTP sem lock nenhum, e uma segunda réplica mandaria para cada MSP a fatura do dia 1 duas vezes.

O time vivia perguntando se esse backend era velho e caótico, e se valia a pena reescrever. A resposta ficou comigo, e tudo que veio depois também: a auditoria, o plano de migração, a arquitetura e a API nova, que foi para produção com os MSPs na release de novembro de 2026, 36 dias depois do primeiro commit. Um colega fez o QA e o code review e montou a release. Desde então o time comercial fechou negócios por causa dela, e para uma reescrita de backend esse é o resultado que mais me importa.

## Chamar de código ruim é mirar no alvo errado

Auditei antes de ter opinião: três auditorias em paralelo com agentes de código (superfície e runtime, qualidade de código, plataforma e segurança), mais uma passada só de contagem num dump de produção. O código se saiu melhor que a fama, com camadas consistentes, TypeScript strict, validação em quase toda entrada e a conta de dinheiro já feita em decimal. O problema estava em outro lugar:

- O código era organizado por camada técnica, então uma mudança de billing abria cinco pastas.
- Os 17 crons rodavam no processo HTTP sem lock e sem fila, o que prendia a API a uma instância.
- Uns 150 dos 430 arquivos de teste mockavam o Prisma, o ORM, ou os models em cima dele. Eles provavam que o código chamava o mock, e iam quebrar todos no dia em que o ORM mudasse.
- Usuários de staff e de tenant tinham duas pilhas de identidade paralelas, então toda correção de auth era escrita duas vezes.

Meu veredito foi "em parte", e deixei escrito que quase tudo dava para corrigir no lugar. Então por que reescrever? Porque toda feature do roadmap passava por billing e identidade, e com testes mockados ninguém mexia no billing sem medo da próxima fatura.

## Três caminhos, cada um com seu pre-mortem

| Caminho                                 | Tempo até gerar valor        | Pre-mortem                                                                   |
| --------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| A. Modernizar no lugar                  | Semanas                      | "Um ano depois ainda é o framework antigo, com remendos."                    |
| B. Reescrever tudo, virada numa data só | Trimestres sem entregar nada | "18 meses depois o billing ainda não migrou e a gente mantém dois sistemas." |
| C. Uma API nova ao lado da antiga       | Semanas para a plataforma    | "O legado nunca morreu porque ninguém marcou a data."                        |

O A era o mais seguro, e mantinha as god classes (um service misturava contabilidade, exportação de CSV e desenho de PDF) e a auth duplicada. O B resolveria tudo se um dia terminasse, e um motor de billing cheio de regras sutis é justamente onde reescritas grandes empacam. Decidi pelo C, e o CTO e o CPO aprovaram. Também recomendei um hardening barato no legado, já que ele ia continuar recebendo tráfego por meses. Sendo sincero, só o canal que os workers do hypervisor usam recebeu parte dele, de um colega, e o resto continua na lista.

## Strangler fig: duas APIs no mesmo banco

A API nova entrou no ar ao lado da legada, no mesmo MySQL. O proxy de borda manda o prefixo novo para a API nova e todo o resto para a legada. O painel novo só fala com a API nova, enquanto o front antigo e os workers do hypervisor (os agentes em cada host que pegam as tarefas de VM) continuam na legada. O lado novo são três processos do mesmo código: a API, um worker que roda os jobs e um scheduler que só enfileira.

```diagram wide A API nova roda ao lado da legada no mesmo MySQL, e o proxy de borda decide quem responde cada requisição
<svg viewBox="0 0 720 440">
  <title>Duas APIs atrás de um proxy de borda, dividindo o mesmo banco</title>
  <edge d="M125 68 L230 102" class="accent" packet="1.8"/>
  <edge d="M360 68 V102" class="c4"/>
  <edge d="M600 68 L490 102" class="c3" packet="2.2" delay="0.6"/>
  <edge d="M300 154 L230 194" class="accent" packet="1.8" delay="0.9" label="prefixo novo" lx="232" ly="170"/>
  <edge d="M420 154 L585 194" class="c4" packet="2.2" delay="1.4" label="todo o resto" lx="534" ly="170"/>
  <edge d="M120 320 V354" class="c5"/>
  <edge d="M340 320 V354" class="c1"/>
  <edge d="M585 320 V385 H482" class="c1"/>
  <node x="20" y="12" w="210" h="56" icon="browser" label="Painel novo" sub="MSPs, front novo" class="c2"/>
  <node x="255" y="12" w="210" h="56" icon="browser" label="Front antigo" sub="ainda no legado" class="c4"/>
  <node x="490" y="12" w="220" h="56" icon="server" label="Workers do hypervisor" sub="pegam tarefas de VM" class="c3"/>
  <node x="160" y="104" w="400" h="50" icon="router" label="Proxy de borda" sub="roteia por prefixo de caminho" class="muted"/>
  <group x="20" y="196" w="420" h="124" label="API nova" icon="code" class="accent"/>
  <node x="35" y="222" w="125" h="84" icon="server" label="api" sub="HTTP, SSE, WS" class="accent"/>
  <node x="170" y="222" w="125" h="84" icon="process" label="worker" sub="roda os jobs" class="accent"/>
  <node x="305" y="222" w="125" h="84" icon="clock" label="scheduler" sub="só enfileira" class="accent"/>
  <group x="465" y="196" w="240" h="124" label="API legada" icon="server" class="c4"/>
  <node x="480" y="222" w="210" h="84" icon="server" label="API Node.js" sub="front antigo + workers" class="c4"/>
  <node x="20" y="356" w="200" h="60" icon="layers" label="Dragonfly" sub="filas, sessões, push" class="c5"/>
  <node x="250" y="356" w="230" h="60" icon="database" label="MySQL" sub="compartilhado pelas duas" class="c1"/>
</svg>
```

A auditoria propunha Valkey para as filas e as sessões. Eu fui de Dragonfly, um store compatível com Redis, e ele me cobrou no mesmo dia: os scripts Lua do BullMQ mexem em chaves que não declaram, e o Dragonfly só permite isso sob um lock global. Uma hashtag no nome da fila e o modo de cluster emulado do Dragonfly resolveram.

Dois ORMs no mesmo banco precisam de uma regra para quem muda o schema, e essa regra mudou duas vezes. No começo o Prisma, do lado legado, era dono de tudo, depois a posse foi dividida tabela por tabela, e em 3 de novembro eu passei o banco inteiro para o lado novo, com migrations só de expansão enquanto a API legada estiver rodando. A identidade foi para uma tabela só, com um tipo e um papel para usuários de staff, de MSP e de empresa final. A API nova verifica os hashes de senha existentes do jeito que estão, então ninguém precisou trocar de senha.

## Paridade de rotas: um teste que não deixa esquecer nenhuma rota

Minha auditoria propunha migrar um domínio por vez, com o billing por último. Não foi o que aconteceu. Com agentes de código trabalhando em paralelo, um por domínio, todos os domínios foram portados em ondas em poucos dias, o motor de billing logo no primeiro dia como módulos puros, sem HTTP e sem banco, e o painel novo passou para a API nova de uma vez.

Foram os testes que deixaram essa velocidade segura. Todo comportamento portado ganhou o teste primeiro, contra um MySQL real, e eu li os testes mockados do legado como especificação, sem copiar nenhum. Dublês de teste só existem para sistemas externos. Dinheiro passa por um value object que espelha as regras decimais do legado, com testes de propriedade provando que um rateio sempre soma o total, e o billing lê a hora de um relógio injetado.

```diagram wide Toda rota legada termina portada, mesclada ou removida com um motivo, e um teste permanente falha se alguma ficar de fora
<svg viewBox="0 0 720 270">
  <title>374 rotas legadas mapeadas em arquivos de paridade, conferidas por um teste de cobertura</title>
  <edge d="M160 130 L233 76" class="c4" packet="2"/>
  <edge d="M160 130 L233 136" class="c4" packet="2" delay="0.5"/>
  <edge d="M160 130 L233 218" class="c4" packet="2" delay="1"/>
  <edge d="M455 76 L533 130" class="accent"/>
  <edge d="M455 136 L533 130" class="accent"/>
  <edge d="M455 218 L533 130" class="accent"/>
  <node x="10" y="80" w="150" h="100" icon="list" label="374 rotas" sub="API legada" class="c4"/>
  <group x="215" y="26" w="260" h="152" label="Arquivos de paridade" icon="doc" class="c5"/>
  <node x="235" y="51" w="220" h="50" icon="check" label="Portada" sub="teste antes, MySQL real" class="ok"/>
  <node x="235" y="111" w="220" h="50" icon="merge" label="Mesclada" sub="absorvida por outra rota" class="c5"/>
  <node x="235" y="193" w="220" h="50" icon="trash" label="Removida" sub="umas 30, sem chamador" class="warn"/>
  <node x="535" y="80" w="175" h="100" icon="test" label="Teste de cobertura" sub="falha se faltar uma rota" class="accent"/>
  <text x="360" y="264" class="sm mid muted">Uma remoção precisa de um motivo escrito para o teste aceitar.</text>
</svg>
```

Cada módulo tem um arquivo de paridade que mapeia o comportamento legado para o código novo, e um teste de cobertura falha se alguma das 374 rotas legadas não estiver num arquivo de paridade ou na lista de remoção. Umas 30 rotas saíram porque nada chamava elas, cada uma conferida contra todos os repositórios de cliente que a gente conhecia, com a aprovação do product owner. Errei em duas: duas rotas de região que removi como sem uso voltaram algumas semanas depois, quando uma feature precisou delas. Portar com teste também revelou bugs do legado, como uma rota de apagar fatura que lia o parâmetro errado e nunca funcionou.

## Cada job tem exatamente um dono

O scheduler só enfileira, e os workers rodam cada job com um id idempotente e retry com backoff, então o job de nota fiscal de outubro pode ser enfileirado duas vezes e mesmo assim roda uma só. Os jobs se encadeiam em vez de chutar um intervalo de horário. Dos 17 crons legados, 15 viraram jobs de fila e 2 foram apagados, porque uma checagem de expiração ou um evento deixou eles sem sentido.

Ligar um job era uma variável de ambiente no começo, e cinco dias depois eu troquei por uma tabela e uma página no backoffice, então a mudança vale na hora, sem deploy. Um job só entra no ar na API nova depois que a flag dele está desligada no legado, e a página mostra essa flag antes de você confirmar. Quando um job perde a execução, o alerta vai para os admins dentro do produto, nunca por e-mail, para que uma fila de e-mail quebrada ainda consiga avisar.

```diagram wide Um job só muda de lado depois que o cron legado está desligado; dali em diante o scheduler enfileira, os workers rodam e uma cadeia substitui os horários fixos
<svg viewBox="0 0 720 330">
  <title>Migrando um cron para a API nova, e a cadeia de abertura do mês</title>
  <edge d="M124 62 H147" packet="1.6"/>
  <edge d="M273 62 H296" packet="1.6" delay="0.4"/>
  <edge d="M422 62 H445" packet="1.6" delay="0.8"/>
  <edge d="M571 62 H594" class="accent" packet="1.6" delay="1.2"/>
  <edge d="M650 214 V116" class="warn dash"/>
  <node x="0" y="12" w="124" h="100" icon="cross" label="Legado off" sub="cron antigo para" class="c4"/>
  <node x="149" y="12" w="124" h="100" icon="settings" label="Ligar" sub="no backoffice" class="c2"/>
  <node x="298" y="12" w="124" h="100" icon="clock" label="Scheduler" sub="só enfileira" class="c3"/>
  <node x="447" y="12" w="124" h="100" icon="layers" label="Fila" sub="id idempotente" class="c5"/>
  <node x="596" y="12" w="124" h="100" icon="process" label="Workers" sub="retry com backoff" class="accent"/>
  <step n="1" x="14" y="12" class="c4"/>
  <step n="2" x="163" y="12" class="c2"/>
  <step n="3" x="312" y="12" class="c3"/>
  <step n="4" x="461" y="12" class="c5"/>
  <step n="5" x="610" y="12"/>
  <text x="0" y="162" class="caps muted">Uma cadeia no lugar de horários fixos</text>
  <edge d="M210 240 C236 240 236 206 258 206" class="c1" packet="1.8"/>
  <edge d="M210 252 C236 252 236 286 258 286" class="c1" packet="1.8" delay="0.9"/>
  <node x="0" y="216" w="210" h="60" icon="invoice" label="Abrir faturas" sub="dia 1, 00:00 UTC" class="c1"/>
  <node x="260" y="176" w="210" h="60" icon="doc" label="Notas fiscais" sub="logo em seguida" class="c1"/>
  <node x="260" y="256" w="210" h="60" icon="bell" label="Lembretes" sub="mesmo dia, 06:00 UTC" class="c1"/>
  <node x="520" y="216" w="200" h="60" icon="eye" label="Watchdog" sub="execução perdida: alerta" class="warn"/>
</svg>
```

## A API nova era mais lenta no começo

Fiz o benchmark das duas APIs numa máquina só, com dados sintéticos, o mesmo banco e as mesmas linhas dos dois lados, mediana de 3 rodadas. Antes de qualquer trabalho de performance, a API nova servia a lista autenticada a 467 requisições por segundo, contra 683 do legado, então Bun e um framework novo não compraram nada sozinhos. Escolhi as mudanças que valiam a pena: sessão lida do Dragonfly em vez do MySQL a cada requisição, prepared statements com a página e a contagem em paralelo, colunas decimais passando direto em vez de convertidas duas vezes, e um cache em memória para o catálogo público com TTL de 60 segundos, esvaziado em todas as instâncias a cada escrita.

```chart Antes do trabalho de performance a API nova era mais lenta que a legada; o salto na leitura pública vem do cache
title: Vazão, benchmark numa máquina só
unit: req/s
Leitura pública, legado | 845
Leitura pública, nova, 1ª versão | 829
Leitura pública, nova, cache quente | 4.322 | accent
Lista autenticada, legado | 683
Lista autenticada, nova, 1ª versão | 467 | bad
Lista autenticada, nova, ajustada | 692 | accent
```

Com o cache quente, a leitura pública foi para 4.322 requisições por segundo, umas 5 vezes o legado. Com o cache desligado dá empate, e a lista autenticada também empata, embora a latência p50 dela tenha caído de 4,48 para 2,17 ms. O boot até a primeira resposta foi de 1.129 para 544 ms. Ou seja, o 5× é cache, e eu conto velocidade como um bônus que precisei conquistar. O motivo para migrar foi ter um billing que a gente consegue testar contra um banco real.

## Como eu trabalhei com os agentes

A auditoria rodou como três auditorias de agentes em paralelo, e a migração do código rodou em ondas, um agente por domínio contra o seu arquivo de paridade. Eu tomei as decisões que eles não podiam tomar: coexistência no mesmo banco, a stack, Dragonfly no lugar do Valkey que a própria auditoria sugeria, absorver o serviço de e-mail na API, acabar com as factories de teste, quais rotas apagar e onde o trabalho de performance valia a pena. Depois eu revisava o que voltava, integrava e devolvia o que não estava certo.

## Onde está hoje

A API nova está em produção com os MSPs desde a release de 25 de novembro de 2026, e o painel novo roda inteiro nela. A [API pública e o servidor MCP](/pt/projects/public-api-mcp) saíram na mesma release, construídos em cima dela. O Bun também cobrou a parte dele: na primeira release de hotfix, um colega descobriu que o resolver de DNS do Bun devolve cada pedaço de um registro TXT como um registro separado, então uma chave DKIM de 2048 bits nunca batia.

Algumas coisas continuam abertas:

- O billing está provado por testes e cenários contra um banco real, mas a rodada em sombra que eu queria, o billing novo ao lado das faturas de produção por um ou dois ciclos, não entrou naquela release.
- Uma pessoa criada no lado legado só chega na API nova quando um script de sync de identidade roda, na mão.
- A API legada ainda atende o front antigo e os workers do hypervisor, e os workers ainda não têm data para migrar. O pre-mortem do caminho C era exatamente isso, então pelo menos eu sei qual falha estou vigiando.

## O que eu levo para a próxima reescrita

- Audite antes de discutir. A nossa auditoria tirou a conversa de "o código é ruim" e levou para jobs, identidade e testes, que é onde o risco estava.
- Porte com testes contra um banco real. Com os testes mockados, eu teria portado os bugs com toda a confiança.
- Torne impossível esquecer uma rota. O teste de cobertura é o único motivo de eu poder dizer que nada ficou para trás.
- Marque a data de desligamento de cada consumidor, workers incluídos, na mesma decisão que começa a reescrita.
