O billing de distribuidores transformou o EdgeDNS, o SaaS de segurança DNS da Starti para MSPs, num canal de revenda. Alguns parceiros MSP queriam revender o produto com marca e preço próprios, e a plataforma não sabia o que era revendedor: as contas eram planas, o billing conhecia uma única unidade e o resto virava trabalho manual no suporte. Criei as contas de distribuidor com faturas em dois níveis, e cada modo de cobrança percorre as faixas de preço no motor que já faturava. A v1 saiu 37 dias depois do primeiro commit, contra uma estimativa de 8 a 12 semanas com três devs, e as telas de billing seguem com zero tickets de suporte desde o lançamento.

Por que um revendedor era tão difícil de encaixar? Porque ele é uma empresa no meio do caminho entre a gente e os clientes dele. A gente cobra o distribuidor, o distribuidor cobra as contas dele, e cada lado só pode enxergar o dinheiro que é seu. Assumi essa feature de ponta a ponta, do discovery com o nosso head de produto até o modelo de dados, o motor de billing, a API e toda a UI. Também errei algumas coisas no caminho, e consertar essas coisas é metade desta história.

## O motor que precisava esticar era meu

Entre dezembro de 2025 e fevereiro de 2026 eu tinha construído o billing das contas normais: o motor que percorre faixas de preço progressivas e aplica pacotes pré-pagos, as faturas e as telas que explicam uma cobrança. Esse motor é o motivo de a revenda ter cabido no tempo que levou, e também era a coisa que eu mais tinha medo de quebrar, porque toda fatura em produção já passava por ele.

```diagram wide O percurso que todo modo de cobrança reaproveita: primeiro as unidades pré-pagas, depois cada faixa de preço em ordem (preços de exemplo)
<svg viewBox="0 0 720 190">
  <title>Do uso à fatura, passando por pré-pago e faixas de preço</title>
  <edge d="M115 90 H151" packet="1.6"/>
  <edge d="M265 90 H301" packet="1.6" delay="0.4"/>
  <edge d="M415 90 H451" packet="1.6" delay="0.8"/>
  <edge d="M565 90 H601" class="accent" packet="1.6" delay="1.2"/>
  <node x="5" y="40" w="110" h="100" icon="counter" label="300 unidades" sub="usadas no ciclo" class="c1"/>
  <node x="155" y="40" w="110" h="100" icon="box" label="150 pré-pagas" sub="cobertas antes" class="c5"/>
  <node x="305" y="40" w="110" h="100" icon="coin" label="50 × R$ 10" sub="faixa 1" class="c3"/>
  <node x="455" y="40" w="110" h="100" icon="coin" label="100 × R$ 8" sub="faixa 2" class="c3"/>
  <node x="605" y="40" w="110" h="100" icon="invoice" label="R$ 1.300" sub="e não R$ 2.800" class="accent"/>
  <step n="1" x="19" y="40" class="c1"/>
  <step n="2" x="169" y="40" class="c5"/>
  <step n="3" x="319" y="40" class="c3"/>
  <step n="4" x="469" y="40" class="c3"/>
  <step n="5" x="619" y="40"/>
  <text x="360" y="178" class="sm mid muted">Todo modo de cobrança percorre as faixas por esse mesmo código.</text>
</svg>
```

## Um RFC que não ficou parado

Escrevi o RFC em 10 de abril de 2026, com o nosso head de produto como aprovador. Ele listava 22 premissas, cada uma com um dono, um nível de confiança e o evento que provaria que ela estava errada, e passou por três iterações em duas semanas. Eu não esperei a terceira para começar a construir: a primeira fase já estava no código em 16 de abril.

Um distribuidor vende em modos de cobrança diferentes, e um distribuidor híbrido mistura esses modos. Ele precisa de cotas para distribuir, de um white label que as contas herdam e de um jeito de entrar numa conta para ajudar, com cada uma dessas ações auditada. O plano de testes que montei para o QA abre com a frase que definiu o nível de exigência de todo o resto: falha aqui vaza dinheiro.

O RFC estimava de 8 a 12 semanas com três devs. A v1 saiu em 21 de maio, 37 dias depois do primeiro commit.

## Faturas em dois níveis para um canal de revenda

A gente manda para o distribuidor uma fatura consolidada por período, com um grupo para o uso próprio dele e um grupo para cada modo que ele revende. O distribuidor, por sua vez, manda para cada conta dele uma fatura individual, no modo daquela conta, pelo preço que ele definiu.

```diagram wide Quem cobra quem: uma fatura consolidada para cima, uma fatura por conta para baixo
<svg viewBox="0 0 720 372">
  <title>Plataforma, distribuidor e contas, com faturas em dois níveis</title>
  <edge d="M360 70 V122" class="accent" packet="1.8" label="fatura consolidada" lx="452" ly="100"/>
  <node x="250" y="12" w="220" h="58" icon="cloud" label="A plataforma" sub="a gente" class="accent"/>
  <group x="40" y="132" w="640" h="104" label="Distribuidor" icon="company" class="c2"/>
  <node x="70" y="158" w="270" h="60" icon="user" label="Uso próprio" sub="cobrado no plano dele" class="c2"/>
  <node x="380" y="158" w="270" h="60" icon="users" label="Revenda" sub="um grupo por modo que ele vende" class="c2"/>
  <edge d="M515 218 L140 290" class="c1" packet="2.2"/>
  <edge d="M515 218 L360 290" class="c1" packet="2.2" delay="0.7"/>
  <edge d="M515 218 L580 290" class="c1" packet="2.2" delay="1.4"/>
  <node x="45" y="294" w="190" h="56" icon="shop" label="Conta" sub="modo A" class="c1"/>
  <node x="265" y="294" w="190" h="56" icon="shop" label="Conta" sub="modo B" class="c1"/>
  <node x="485" y="294" w="190" h="56" icon="shop" label="Conta" sub="modo C" class="c1"/>
  <text x="360" y="368" class="sm mid muted">Cada conta recebe a própria fatura, no próprio modo, pelo preço do distribuidor.</text>
</svg>
```

Na tela, a contagem de unidades fica separada por modo e nunca é somada, porque somar duas unidades diferentes dá um número que ninguém consegue explicar. Só o dinheiro atravessa os modos. Os distribuidores também montam o próprio catálogo de planos, e cada funcionalidade tem uma flag dizendo se ela pode ser revendida. Um distribuidor pode negar o que a gente libera, e nunca consegue adicionar algo que a gente não vendeu para ele.

## Cinco decisões que mudaram durante o build

Sinceramente, essa é a parte de que eu mais gosto.

```diagram wide O que o RFC e os meus primeiros commits diziam, e o que foi para produção
<svg viewBox="0 0 720 340">
  <title>Cinco decisões de design e o que ficou no lugar</title>
  <text x="8" y="20" class="caps muted">Decidido</text>
  <text x="400" y="20" class="caps accent">O que foi para produção</text>
  <node x="8" y="34" w="320" h="50" icon="cross" label="Tabelas de preço paralelas" sub="RFC, 10 de abril" class="bad"/>
  <edge d="M330 59 H396" class="accent"/>
  <node x="400" y="34" w="312" h="50" icon="check" label="Um percurso de faixas genérico" sub="28 de abril" class="ok"/>
  <node x="8" y="94" w="320" h="50" icon="cross" label="Tabela de restrição polimórfica" sub="24 de abril" class="bad"/>
  <edge d="M330 119 H396" class="accent"/>
  <node x="400" y="94" w="312" h="50" icon="check" label="Uma tabela para todo tipo de plano" sub="28 de abril" class="ok"/>
  <node x="8" y="154" w="320" h="50" icon="cross" label="Entidade nova para uma unidade" sub="RFC" class="bad"/>
  <edge d="M330 179 H396" class="accent"/>
  <node x="400" y="154" w="312" h="50" icon="check" label="Uma linha que o sistema já tinha" sub="13 de maio" class="ok"/>
  <node x="8" y="214" w="320" h="50" icon="cross" label="Plataforma como distribuidor raiz" sub="24 de maio" class="bad"/>
  <edge d="M330 239 H396" class="accent"/>
  <node x="400" y="214" w="312" h="50" icon="check" label="Removido, o papel de admin basta" sub="22 de junho" class="ok"/>
  <node x="8" y="274" w="320" h="50" icon="cross" label="Contador de requisições ao vivo" sub="27 de maio" class="bad"/>
  <edge d="M330 299 H396" class="accent"/>
  <node x="400" y="274" w="312" h="50" icon="check" label="Batch noturno, decisão do CTO" sub="9 de junho" class="ok"/>
</svg>
```

O RFC recomendava três conjuntos paralelos de tabelas de preço, um por modo, para que nada no motor existente precisasse mudar. Eu também tinha deixado a saída escrita nele: se as estruturas paralelas começassem a custar mais do que uma versão genérica, a gente trocava para a genérica. Duas semanas depois, custaram, e em 28 de abril todos os modos passaram a percorrer as faixas pelo mesmo código que já cobrava em produção.

Em 24 de abril, numa sessão longa com o agente de código, eu adicionei uma tabela de restrição de funcionalidades polimórfica: uma tabela, duas colunas de plano que aceitavam nulo, e exatamente uma delas preenchida. A ideia era minha, desde o discovery ("é uma tabela fraca, dá para reaproveitar"). Quatro dias depois, revisando, eu desfiz. Ela obrigava chaves estrangeiras nulas, perdia a constraint única nativa e deixava para a aplicação garantir sozinha uma regra de ou-exclusivo. Na mesma noite eu juntei todo tipo de plano numa tabela só, com uma coluna de tipo, e as restrições voltaram a ter um caminho único.

As outras duas foram menores. O RFC dava uma entidade própria para uma das unidades de cobrança, e em 13 de maio ela virou uma linha que o sistema já tinha, levando junto uma proteção inteira contra divergência. Para a v1.3 eu modelei a própria plataforma como o distribuidor raiz, para acabar com os desvios só de admin, mas o seed quebrava em banco zerado e a raiz falsa não acrescentava nada que o papel de admin já não desse, então eu removi.

Essa unificação também me custou um bug, e fui eu que introduzi. Dois dias depois, antes de qualquer release, descobri que a listagem de tabelas de preço devolvia todas as tabelas, então um distribuidor conseguia ler, editar ou apagar os preços de outro. Coloquei o escopo do tenant em toda query e fiz uma tabela alheia responder 404 em vez de 403, para o distribuidor nem descobrir que a outra tabela existe.

## Quarenta perguntas depois, eu me contradisse de novo

Usar a v1 internamente, junto com o feedback dos stakeholders, resultou em cinco problemas: o dono da plataforma não estava no meu modelo, os limites de requisição não conheciam os modos de cobrança, os rótulos misturavam escopo de conta com escopo de distribuidor, os pedidos de cota chegavam pelo WhatsApp sem trilha de auditoria, e os admins precisavam impersonar um distribuidor só para ver as contas dele.

Em 25 de maio eu rodei uma sessão de design estruturada para a v1.3, uma entrevista em que o agente percorre a árvore de decisões galho por galho e não deixa uma pergunta fechar sem resposta. A regra que eu mesmo adicionei, e em que todo o resto se apoia, é a regra de isolamento: um distribuidor nunca enxerga o billing nem as contas de outro distribuidor.

O meu momento favorito foi a sessão se contradizendo. Na pergunta 1 eu troquei o limite global de requisições por um limite por modo. Na pergunta 41 eu derrubei isso também: o limite é sempre por unidade, com um override opcional por conta, e o total é derivado. Dois limites gravados seriam duas fontes da verdade, e eu tinha passado quarenta perguntas construindo em cima de uma delas.

A sessão também separou em dois o uso de um distribuidor híbrido, para ele poder ter um acordo para o que usa e outro para o que revende.

```diagram wide As unidades pré-pagas cobrem primeiro o uso próprio do distribuidor; o que sobra da revenda percorre o plano de revenda
<svg viewBox="0 0 720 240">
  <title>Fechamento híbrido com 8 unidades pré-pagas</title>
  <edge d="M160 104 C196 104 196 52 228 52" class="c5" packet="1.8"/>
  <edge d="M160 136 C196 136 196 184 228 184" class="c5" packet="1.8" delay="0.9"/>
  <edge d="M432 52 H496" class="dash"/>
  <edge d="M432 184 H496" class="c3" packet="1.4"/>
  <node x="8" y="72" w="150" h="96" icon="box" label="8 pré-pagas" sub="unidades do pacote" class="c5"/>
  <step n="1" x="196" y="78" class="c5"/>
  <step n="2" x="196" y="160" class="c5"/>
  <node x="230" y="20" w="200" h="64" icon="user" label="Uso próprio: 5" sub="5 cobertas, 0 cobradas" class="c2"/>
  <node x="230" y="152" w="200" h="64" icon="users" label="Revenda: 10" sub="3 cobertas, 7 cobradas" class="c1"/>
  <node x="500" y="20" w="212" h="64" icon="coin" label="Plano próprio" sub="nada sobra para cobrar" class="c2"/>
  <node x="500" y="152" w="212" h="64" icon="coin" label="Plano de revenda" sub="7 unidades nas faixas dele" class="c3"/>
</svg>
```

Os pedidos de cota também saíram do WhatsApp e foram para dentro do produto. Uma conta pede mais ao distribuidor, o distribuidor aprova numa caixa de entrada, e a mudança passa pelo fluxo normal de atualização com um registro de auditoria.

## Um contador 2 mil vezes mais rápido que não foi para produção

Aplicar um limite por modo levantou a questão de contar requisições DNS em tempo real, então eu fiz o benchmark de dois contadores: um no próprio processo, descarregado em segundo plano, e um incremento síncrono num cache compartilhado a cada query. Medido sozinho, o contador no processo custava 71 nanossegundos por chamada, e o síncrono custava 147.597.

```chart Requisições por segundo numa simulação do handler, com cada forma de contar
title: Vazão por contador
unit: req/s
Sem contador | 10.780.000
Contador no processo | 5.360.000 | accent
Cache compartilhado síncrono | 55.500 | bad
```

Numa simulação do handler, o contador no processo acrescentava cerca de 0,1 µs a cada requisição e o síncrono cerca de 20 µs. Contra um p95 de produção de 150 µs, isso dá 0,07% e 13%, sendo que o limite aceitável era 5%. O nosso CTO olhou os números e não escolheu nenhum dos dois. A gente já coletava o uso toda noite para o billing, então o batch noturno ganhou mais uma tarefa, marcar os clientes acima do limite, e o resolver não precisou de nenhuma mudança. Eu gostava do meu contador, e mesmo assim o CTO estava certo, já que um limite verificado uma vez por dia basta para um produto cobrado uma vez por mês.

## Um fechamento em cascata que congela cada fatura

O uso real achou mais um bug, e dos ruins para um produto de billing: uma fatura de meses atrás mostrava o consumo de hoje, porque a página de detalhes recalculava tudo a partir do estado atual em toda leitura. Desde 3 de junho, fechar um distribuidor fecha em cascata. A fatura consolidada e a fatura de cada conta ativa fecham juntas numa transação só, qualquer falha desfaz a cascata inteira, e uma fatura fechada é montada a partir de dados congelados para sempre.

No dia seguinte comecei a refazer o fechamento inteiro como um job em segundo plano que o financeiro pode ver antes, cancelar e retomar, e o [fechamento de faturas assíncrono](/pt/projects/async-invoice-close) conta essa parte.

## Como eu trabalhei com o agente

Construí isso com um agente de código, do jeito que eu construo quase tudo hoje. Eu discuto o design com ele, tomo a decisão, ele escreve, e eu reviso e devolvo até ficar certo. A tabela polimórfica saiu de uma dessas sessões longas, e foi a revisão alguns dias depois que desfez ela. Para a v1.3 eu deixei o agente me entrevistar em vez de escrever o design sozinho, e foi nessa entrevista que eu me peguei contradizendo uma decisão de quarenta perguntas antes.

## Onde está hoje

A v1.3 saiu em julho de 2026, e o canal de revenda está em produção desde outubro de 2026. As telas de billing não geraram nenhum ticket de suporte desde o lançamento e tiveram um bug pequeno, já corrigido. Duas coisas ainda estão abertas: os pedidos de cota ainda não mandam notificação, e um distribuidor não consegue pedir mais cota para a própria plataforma de dentro do produto.

## O que eu levaria adiante

- Escreva a saída junto com a decisão. A saída das tabelas de preço estava no RFC duas semanas antes de eu precisar dela.
- Reverta cedo. A tabela polimórfica viveu quatro dias numa branch, onde desfazer era barato.
- Meça a opção rápida antes de defender ela, e deixe a opção sem graça ganhar quando os números mandarem.
- Uma cobrança tem que se explicar sozinha. Se alguém precisa do suporte para entender uma fatura, o bug é a fatura.
