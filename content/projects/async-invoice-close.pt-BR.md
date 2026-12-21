No EdgeDNS, o SaaS de segurança DNS da Starti para MSPs, o financeiro fecha as faturas de cada dia de cobrança com um botão só, e esse botão era uma única requisição HTTP síncrona. Na escala-alvo de 5.000 contas num mesmo dia de ciclo, ela daria timeout no meio da única ação do billing que ninguém consegue desfazer. Refiz o fechamento como um job em segundo plano com o estado numa tabela do MySQL: o financeiro vê um preview da execução, acompanha, pode cancelar, e uma queda retoma de onde parou. A checagem de duplicidade das contas de nível superior passou de uma query por conta para uma por execução, e 74 specs novas cobrem o fluxo.

Fechar é a única ação do billing que a gente não consegue desfazer, porque uma fatura fechada vira um snapshot congelado. O botão antigo deixava o navegador segurando a chamada enquanto o servidor passava por cada conta e gravava uma fatura por vez. Com 5.000 contas, essa requisição passaria do timeout de 60 segundos do proxy, e o financeiro receberia um 504 enquanto o servidor continuava fechando faturas por trás, sem job id e sem uma lista do que já tinha fechado.

Ninguém tinha batido nesse 504 ainda, e eu preferi resolver antes do primeiro dia de ciclo em que ele aparecesse. Assumi isso de ponta a ponta, da sessão de design e do RFC até a API, o worker e o fluxo do frontend. Eu também tinha escrito o fechamento síncrono original e o motor de billing por baixo dele, entre dezembro e fevereiro, então de certa forma eu estava consertando o meu próprio código.

```diagram wide Uma requisição aberta durante o fechamento inteiro vira um job que o navegador acompanha
<svg viewBox="0 0 720 340">
  <title>O fechamento síncrono e o job que entrou no lugar</title>
  <group x="8" y="14" w="704" h="124" label="Antes: uma requisição aberta" icon="warning" class="bad"/>
  <edge d="M182 76 H206" class="muted"/>
  <edge d="M350 76 H374" class="muted"/>
  <edge d="M514 76 H538" class="bad" packet="1.2"/>
  <node x="24" y="44" w="158" h="64" icon="browser" label="Navegador" sub="espera tudo" class="c1"/>
  <node x="210" y="44" w="140" h="64" icon="router" label="Proxy" sub="corta em 60 s" class="warn"/>
  <node x="378" y="44" w="136" h="64" icon="server" label="API" sub="fecha 5.000" class="c2"/>
  <node x="542" y="44" w="152" h="64" icon="invoice" label="Faturas" sub="seguem fechando" class="bad"/>
  <text x="360" y="128" class="sm mid muted">O navegador mostra um 504 enquanto a API segue fechando faturas por trás.</text>
  <group x="8" y="170" w="704" h="162" label="Depois: um job" icon="process" class="accent"/>
  <edge d="M174 250 H194" class="accent" packet="1.6"/>
  <edge d="M348 250 H368" class="accent" packet="1.6" delay="0.5"/>
  <edge d="M522 250 H542" class="accent" packet="1.6" delay="1"/>
  <node x="24" y="200" w="150" h="100" icon="search" label="Preview" sub="contagem + estimativa" class="c5"/>
  <node x="198" y="200" w="150" h="100" icon="rocket" label="Início" sub="job id na hora" class="c1"/>
  <node x="372" y="200" w="150" h="100" icon="process" label="Worker" sub="conta por conta" class="c2"/>
  <node x="546" y="200" w="150" h="100" icon="list" label="Relatório" sub="fechadas e puladas" class="ok"/>
  <step n="1" x="38" y="200" class="c5"/>
  <step n="2" x="212" y="200" class="c1"/>
  <step n="3" x="386" y="200" class="c2"/>
  <step n="4" x="560" y="200" class="ok"/>
  <text x="360" y="320" class="sm mid muted">O navegador consulta o job a cada 3 s e se reconecta a ele depois de um reload.</text>
</svg>
```

## Um 504 que ainda não tinha acontecido

O timeout é o problema óbvio e o pior deles, porque ele cai no meio de commits que ninguém consegue reverter. O operador vê um erro, as faturas continuam fechando, e o único jeito de saber o que aconteceu é pedir para alguém da engenharia olhar o banco. Junto vinham dois problemas menores. Ninguém conseguia ver quantas contas ou quanto dinheiro uma execução ia tocar antes de apertar o botão, e a resposta trazia todos os resultados inline, milhares de linhas para o navegador renderizar de uma vez.

## O contrato esqueceu dos distribuidores

Comecei pela tela. Com um agente de código trabalhando no repositório do frontend, refiz a página como um fluxo assíncrono: escolher o escopo, ver o preview, disparar, acompanhar e depois ler um relatório paginado. O agente também escreveu o contrato da API que a página esperava. Subir a página antes da API não tinha risco nenhum para os dados, porque nada fecha sem um disparo bem-sucedido, e até a API chegar as chamadas novas só falhavam.

Aí eu sentei para desenhar a API, e o contrato tinha uma premissa errada, num código que eu conhecia muito bem. Ele assumia que uma conta fecha uma fatura. No dia anterior eu tinha entregado o [fechamento em cascata dos distribuidores](/pt/projects/distributor-billing), os nossos revendedores: um distribuidor fecha a fatura consolidada dele mais a fatura de cada subconta ativa, tudo numa transação só. O contrato não sabia que a cascata existia, e para ser justo ela tinha um dia de vida.

Por que isso importa para uma barra de progresso? Porque a unidade que você conta decide o dinheiro. Se eu achatasse as subcontas na contagem, o total contaria o dinheiro delas duas vezes, já que a fatura consolidada já inclui as subcontas, e o progresso pularia N de uma vez num único commit. Aninhar as subcontas embaixo do distribuidor exigia uma mudança de contrato que a página não tinha. Então uma unidade é uma conta de nível superior: o distribuidor conta uma vez, e a cascata dele vive dentro dessa unidade. Aceitei uma mudança de comportamento por isso, uma subconta pulada dentro de uma cascata não aparece mais como uma linha própria no relatório.

```diagram wide Um distribuidor fecha como uma unidade: a cascata inteira é uma transação, uma linha no relatório e um passo no progresso
<svg viewBox="0 0 720 256">
  <title>A unidade de contagem numa cascata de distribuidor</title>
  <edge d="M228 112 L90 134" class="c2" packet="1.8"/>
  <edge d="M228 112 V134" class="c2" packet="1.8" delay="0.6"/>
  <edge d="M228 112 L366 134" class="c2" packet="1.8" delay="1.2"/>
  <edge d="M448 132 C472 132 472 65 496 65" class="accent"/>
  <edge d="M448 132 C472 132 472 139 496 139" class="accent" packet="1.6"/>
  <edge d="M448 132 C472 132 472 213 496 213" class="accent"/>
  <group x="8" y="24" w="440" h="216" label="Distribuidor: uma unidade" icon="company" class="c2"/>
  <node x="28" y="52" w="400" h="60" icon="invoice" label="Fatura consolidada" sub="já inclui as subcontas" class="c2"/>
  <node x="28" y="136" w="124" h="60" label="Subconta" sub="fatura" class="c1"/>
  <node x="166" y="136" w="124" h="60" label="Subconta" sub="fatura" class="c1"/>
  <node x="304" y="136" w="124" h="60" label="Subconta" sub="fatura" class="c1"/>
  <text x="228" y="224" class="sm mid muted">Tudo isso faz commit numa transação só, ou nada faz.</text>
  <node x="500" y="36" w="212" h="58" icon="list" label="1 linha no relatório" sub="fatura consolidada" class="accent"/>
  <node x="500" y="110" w="212" h="58" icon="counter" label="1 passo no progresso" sub="depois do commit" class="accent"/>
  <node x="500" y="184" w="212" h="58" icon="coin" label="Valor somado 1 vez" sub="sem total em dobro" class="accent"/>
</svg>
```

## O estado do job mora numa tabela do MySQL

Desenhei a API numa sessão longa em que uma skill de grilling me entrevistou uma pergunta por vez, e antes de cada resposta a gente lia o código que a pergunta tocava. Foi nessa auditoria que a cascata apareceu. Estas foram as decisões que deram forma ao job:

| Pergunta                            | O que eu escolhi                                                                                                                    | O que eu descartei, e por quê                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Onde fica o estado do job           | Uma tabela no MySQL, com a fila carregando só o job id, no mesmo padrão dos jobs de exportação de relatório que um colega construiu | Estado só no armazenamento da fila não pagina o relatório nem sobrevive a um restart, e um híbrido deixa duas fontes da verdade para reconciliar depois de uma queda |
| Onde fica o resultado de cada conta | Uma tabela própria, uma linha por conta                                                                                             | Marcar a tabela de faturas amarra dados congelados a uma ferramenta de admin, e um blob JSON não pagina com 5.000                                                    |
| Duas pessoas fechando o mesmo dia   | Um job ativo por data de fechamento; disparar de novo devolve o job que já está rodando                                             | Um lock por admin ainda deixa dois admins disputarem a mesma data                                                                                                    |
| Onde o worker roda                  | Um pool de workers próprio, com no máximo dois jobs ao mesmo tempo                                                                  | Dividir o pool de exportação deixa uma enxurrada de um lado travar o outro                                                                                           |

O progresso não tem contadores. Processadas, fechadas, puladas e o total parcial são agregações sobre as linhas de item, então não existe contador gravado para divergir depois de uma queda.

## Uma conta com problema ou um worker morto não largam a execução no meio

O fechamento antigo retornava no primeiro erro. Numa sequência de commits irreversíveis, isso quer dizer que uma conta quebrada para tudo que vem depois dela, com parte do dia já fechada. Agora uma conta que falha vira uma linha pulada, com o erro como motivo, e a execução segue. Um job só termina como falho num erro fatal, como não conseguir nem resolver a lista de contas.

As linhas de item também são o cursor de retomada. Se o worker morre, a fila pega o job de novo, e o worker monta o conjunto de contas que já têm linha e pula todas elas. O progresso vem dessas mesmas linhas, então a barra já está certa quando o job volta. Eu considerei só passar por tudo de novo de forma idempotente, que é mais simples, mas toda conta fechada antes da queda voltaria como "já fechada", e o relatório ia mentir sobre o que a execução fez.

```diagram wide As linhas de item são o cursor de retomada: depois de uma queda o worker pula toda conta que já tem linha
<svg viewBox="0 0 720 260">
  <title>Retomando um job de fechamento depois que o worker morre</title>
  <edge d="M327 102 V158" class="bad" label="a fila tenta de novo" lx="327" ly="130"/>
  <text x="24" y="34" class="caps muted">Primeira tentativa</text>
  <node x="24" y="46" w="62" h="56" label="#1" sub="fechada" class="ok"/>
  <node x="92" y="46" w="62" h="56" label="#2" sub="fechada" class="ok"/>
  <node x="160" y="46" w="62" h="56" label="#3" sub="pulada" class="warn"/>
  <node x="228" y="46" w="62" h="56" label="#4" sub="fechada" class="ok"/>
  <node x="296" y="46" w="62" h="56" label="#5" sub="queda" class="bad"/>
  <node x="364" y="46" w="62" h="56" label="#6" sub="na fila" class="muted"/>
  <node x="432" y="46" w="62" h="56" label="#7" sub="na fila" class="muted"/>
  <node x="500" y="46" w="62" h="56" label="#8" sub="na fila" class="muted"/>
  <node x="568" y="46" w="62" h="56" label="…" class="muted"/>
  <node x="636" y="46" w="62" h="56" label="#5.000" sub="na fila" class="muted"/>
  <text x="24" y="150" class="caps muted">Nova tentativa</text>
  <node x="24" y="162" w="62" h="56" label="#1" sub="tem linha" class="c5"/>
  <node x="92" y="162" w="62" h="56" label="#2" sub="tem linha" class="c5"/>
  <node x="160" y="162" w="62" h="56" label="#3" sub="tem linha" class="c5"/>
  <node x="228" y="162" w="62" h="56" label="#4" sub="tem linha" class="c5"/>
  <node x="296" y="162" w="62" h="56" label="#5" sub="fechando" class="accent"/>
  <node x="364" y="162" w="62" h="56" label="#6" sub="na fila" class="muted"/>
  <node x="432" y="162" w="62" h="56" label="#7" sub="na fila" class="muted"/>
  <node x="500" y="162" w="62" h="56" label="#8" sub="na fila" class="muted"/>
  <node x="568" y="162" w="62" h="56" label="…" class="muted"/>
  <node x="636" y="162" w="62" h="56" label="#5.000" sub="na fila" class="muted"/>
  <text x="360" y="248" class="sm mid muted">Contas com linha são puladas, e o progresso é contado a partir dessas mesmas linhas.</text>
</svg>
```

O cancelamento funciona entre uma conta e outra, sem rollback. Uma cascata em andamento termina a transação dela, e o job acaba como cancelado. Os jobs de exportação que eu copiei registram um cancelamento como "falhou", e eu não queria o financeiro lendo isso numa execução que ele parou de propósito.

## O preview conta exato e estima o dinheiro

O preview conta as contas elegíveis por plano e as puladas por motivo, e as duas contagens são exatas e baratas. O dinheiro é uma estimativa, montada a partir da fatura fechada mais recente de cada conta e marcada como aproximada. Um total exato significa rodar a conta do billing para cada conta, que é justamente a parte lenta que eu estava levando para um worker, então um preview exato daria timeout com 5.000 igual ao fechamento antigo. O valor exato vai se acumulando no job enquanto ele roda.

## Cache read-through para um N+1 que eu mesmo escrevi

Fechar uma conta roda o motor de billing, e o motor buscava o mesmo plano três vezes por conta e as tabelas de preço até três vezes, mais uma checagem de duplicidade e uma busca de distribuidor por conta. Em 5.000 contas ele buscava o mesmo punhado de planos de novo e de novo. O motor era meu, então esse N+1 também era.

Não mexi no código do billing. O worker monta o motor com decorators de cache read-through que implementam as mesmas interfaces de repositório, com escopo de uma execução, o que de quebra dá para a execução um snapshot de preços consistente. Queries em lote substituíram as buscas por conta: uma para os nomes das contas, uma query `IN` para as contas já fechadas no período e uma para detectar distribuidores. Os endpoints de billing ao vivo continuam com os repositórios sem cache.

```diagram wide Por execução, cada busca por conta virou uma query em lote, e os dados de referência carregam uma vez por linha distinta
<svg viewBox="0 0 720 300">
  <title>Buscas por execução antes e depois, com 5.000 contas</title>
  <text x="8" y="20" class="caps muted">Antes, por execução</text>
  <text x="400" y="20" class="caps accent">Depois, por execução</text>
  <edge d="M330 59 H396" class="accent" packet="1.6"/>
  <edge d="M330 119 H396" class="accent" packet="1.6" delay="0.4"/>
  <edge d="M330 179 H396" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M330 239 H396" class="accent" packet="1.6" delay="1.2"/>
  <node x="8" y="34" w="320" h="50" icon="search" label="Checagem de duplicidade por conta" sub="5.000 na escala-alvo" class="bad"/>
  <node x="400" y="34" w="312" h="50" icon="check" label="Uma query IN para o período" sub="1 query, fora das cascatas" class="ok"/>
  <node x="8" y="94" w="320" h="50" icon="company" label="Busca de distribuidor por conta" sub="5.000 na escala-alvo" class="bad"/>
  <node x="400" y="94" w="312" h="50" icon="check" label="Uma query em lote" sub="1 query" class="ok"/>
  <node x="8" y="154" w="320" h="50" icon="user" label="Busca de nome por conta" sub="5.000 na escala-alvo" class="bad"/>
  <node x="400" y="154" w="312" h="50" icon="check" label="Uma query para todos os nomes" sub="1 query" class="ok"/>
  <node x="8" y="214" w="320" h="50" icon="layers" label="Mesmo plano buscado 3 vezes" sub="por conta, mais as tabelas de preço" class="bad"/>
  <node x="400" y="214" w="312" h="50" icon="check" label="Uma vez por plano distinto" sub="em cache durante a execução" class="ok"/>
  <text x="360" y="290" class="sm mid muted">Os números de antes vêm da leitura do código; os de depois, do teste com 5.000 contas.</text>
</svg>
```

Provei com contagem de chamadas em vez de tempo. Uma fixture de 5.000 contas (4.500 elegíveis, 500 já fechadas, 50 distribuidores) garante que cada query em lote roda exatamente uma vez, e as specs de cache garantem uma busca real por id distinto. Contagem é determinística, então o teste não fica instável do jeito que um teste de tempo ficaria. A ressalva honesta é que dentro de uma cascata de distribuidor cada subconta ainda faz a própria checagem de duplicidade, e o worker relê o job antes de cada conta para ver se ele foi cancelado.

## O bug que ficava abaixo dos mocks

Na sessão de design eu decidi pular os testes de integração. O harness de integração antigo estava comentado e usava uma biblioteca que as nossas regras de teste proíbem, então eu fui de testes unitários primeiro, com repositórios mockados. Três dias depois da implementação principal, essa decisão me custou um bug. Um job para todas as contas gravava o escopo como NULL do SQL numa coluna JSON, toda leitura desse job dava 500, e o worker travava nele. Um mock nunca lê uma coluna de verdade, então nenhum teste unitário conseguia ver isso. Passei a gravar o escopo como um array JSON vazio e adicionei uma suíte de integração contra um MySQL de verdade para o repositório do job, que é a camada que os mocks pulam.

## Como eu trabalhei com os agentes

O frontend e o contrato saíram de um agente de código no repositório do app, comigo revisando e devolvendo até o fluxo ficar certo. Na API eu deixei a skill de grilling me entrevistar em vez de escrever o design sozinho: ela pergunta, a gente lê o código junto, eu decido, e ela registra a decisão com as opções que eu descartei. O ponto cego do contrato é a parte de que eu mais lembro, porque um agente escreveu ele do ponto de vista da tela, e foi a auditoria do código na sessão seguinte que pegou a cascata.

## Onde está hoje

A sessão de design foi em 4 de junho de 2026, a API e o worker ficaram prontos em 10 de junho, e a correção e a suíte de integração vieram em 13 de junho. Tudo foi para produção no release de julho de 2026. As 5.000 contas são uma meta, a escala para a qual o design foi feito antes da hora, e eu ainda não tenho uma execução cronometrada nesse tamanho, então hoje a prova são as contagens de chamadas e o design, sem uma medição de produção por trás.

## O que eu levaria para o próximo

- Conserte uma ação irreversível antes da primeira falha. Um 504 projetado num botão que não dá para desfazer já era motivo suficiente, e esperar o de verdade significa remontar pelo banco o que fechou.
- Conte a unidade do jeito que o dinheiro conta. Um distribuidor é uma unidade porque a fatura dele já contém as outras.
- Um número aproximado agora, marcado como aproximado, é melhor que um exato que dá timeout.
- Testes unitários primeiro funcionam, mas tudo que grava numa coluna de verdade merece um teste contra o banco de verdade.
