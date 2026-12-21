O faturamento da Vituax, a cloud white-label da Starti para MSPs, agora congela os valores de uma fatura fechada e calcula todo número no servidor, então o navegador só formata strings decimais. Os MSPs (empresas que cuidam da TI de outras empresas) revendem as VMs para os clientes deles, e cada número da fatura precisa sobreviver a uma conversa com a gente e outra com o cliente. Construí o backend e as telas de faturamento, criei pools de recursos a preço mensal fixo e deixei um motor de cobrança onde havia dois. Faturamento e pools saíram 20 dias depois da primeira sessão de design, e um fix rodado contra um backup de produção não alterou nenhuma fatura fechada.

Quando eu comecei, o painel novo não tinha nenhuma área de faturamento, o backend calculava "este mês" de dois jeitos diferentes, e uma fatura fechada ainda lia parte do conteúdo ao vivo, então uma fatura antiga podia mudar sem o MSP saber.

Essa foi minha primeira tarefa na Vituax, e eu conduzi do discovery até o release de outubro: o contrato da API, o backend de faturamento, as telas de faturamento e um backoffice. Começou como algumas telas e virou o próprio modelo de cobrança, com pools de recursos, tabelas de preço versionadas e um único motor por trás de toda fatura.

## Li o código antes de desenhar qualquer tela

Já existia um protótipo, e o caminho fácil era só ligar ele na API. Em 28 de agosto, em vez disso, eu passei pelo código do qual as telas iam depender e anotei 24 achados. O número principal do protótipo não tinha fonte na API. Dois services do backend discordavam se "este mês" queria dizer o que já tinha acumulado ou a projeção até o fim do mês. Uma fatura fechada guardava os preços num snapshot em JSON, com erro de float e tudo, enquanto o emissor era lido ao vivo a cada renderização, então um rebranding de MSP teria reescrito o emissor de todo o histórico de faturas dele.

No dia seguinte eu conferi meu próprio plano de dentro do backend, e 6 das 24 afirmações sobre o backend estavam erradas. Um índice único que eu tinha planejado não bloquearia nada, porque o MySQL trata NULLs como distintos e metade daquelas colunas é sempre NULL. Colocar autenticação no link de pagamento teria quebrado o link que o cliente clica no e-mail de cobrança. E o valor corrigido pelo admin precisava chegar em sete lugares ao mesmo tempo, nota fiscal incluída, senão o pagamento cobraria um número enquanto a nota fiscal e o PDF mostrariam outro.

## Dinheiro calculado no servidor, em strings decimais

A decisão em que todo o resto se apoia é que o servidor calcula todo número e o dinheiro trafega como string decimal, então o navegador só formata. Um número de cobrança precisa de uma fonte só, e no momento em que um componente começa a somar coisas, passam a existir duas.

O contrato também parou de adivinhar. O mês aberto devolve os dois totais, acumulado e projetado, em campos separados e rotulados, junto com a data de referência do cálculo. O que uma decisão já custou (cobrado) e o que ela ainda vai somar até o fim do mês (estimado) também são campos separados. Na tela o estimado ganha um til e um rótulo apagado, e um teste garante que os dois nunca aparecem somados.

```diagram wide Dois totais enquanto o mês está aberto, uma fatura congelada depois que ele fecha, e o servidor calcula todo número
<svg viewBox="0 0 720 250">
  <title>Do uso diário até a fatura congelada</title>
  <edge d="M112 120 H140" class="c1" packet="1.6"/>
  <edge d="M340 120 H364" class="c3" packet="1.6" delay="0.5"/>
  <edge d="M472 120 H496" class="accent" packet="1.6" delay="1"/>
  <node x="8" y="70" w="104" h="100" icon="chart" label="Uso diário" sub="por VM, por dia" class="c1"/>
  <group x="144" y="36" w="196" h="168" label="Mês aberto" icon="refresh" class="c1"/>
  <node x="156" y="58" w="172" h="60" icon="trend" label="Acumulado" sub="até agora" class="c1"/>
  <node x="156" y="128" w="172" h="60" icon="chart" label="Projetado" sub="até o fim do mês" class="c1"/>
  <node x="368" y="70" w="104" h="100" icon="calendar" label="Dia 1" sub="o mês fecha" class="c3"/>
  <group x="500" y="36" w="212" h="168" label="Fatura fechada" icon="lock" class="accent"/>
  <node x="512" y="58" w="188" h="60" icon="lock" label="Termos congelados" sub="versão da tabela" class="accent"/>
  <node x="512" y="128" w="188" h="60" icon="invoice" label="Total calculado" sub="o valor cobrado" class="accent"/>
  <step n="1" x="22" y="70" class="c1"/>
  <step n="2" x="382" y="70" class="c3"/>
  <text x="360" y="236" class="sm mid muted">O servidor manda todo valor como string decimal. O navegador só formata.</text>
</svg>
```

As datas me pegaram na sessão de design. Minha primeira resposta foi "converte tudo para o horário de São Paulo", até aparecer o contraexemplo: meia-noite UTC de 1º de julho vira 21h de 30 de junho em São Paulo, e uma fatura de julho ia sair dizendo que começou em junho. Hoje os campos de calendário ficam como dia UTC, e só instantes de verdade, como a hora de um pagamento, são convertidos, com o fuso no rótulo.

## Meu próprio fix de performance cobrava a menos

Antes do primeiro deploy eu escrevi um registro de riscos de produção, com um gate de pré-voo e sete playbooks de incidente. Um dos checks do gate era paridade: faturar o mesmo mês com a query antiga e com a nova e comparar centavo por centavo. Meu próprio handoff tinha prescrito um fix de performance, que lia só os logs do mês mais a última linha antes dele, e o gate reprovou. A última linha antes do mês nem sempre menciona o disco extra de uma VM, então uma VM perdeu o disco no mês e saiu uns 14% abaixo. O SQL óbvio para a query extra também estava errado. Checar que uma lista em JSON não está vazia é uma regra diferente da regra do código, "a soma dos discos é maior que zero", e essa versão deixou a VM afetada 19,5% abaixo.

```chart Menor é melhor: o gate de paridade pegou as duas queries erradas antes de elas cobrarem alguém
title: Cobrança a menos na VM afetada, por query
unit: %
Duas queries, meu handoff | 13,9 | bad
Três queries, SQL óbvio | 19,5 | bad
Três queries, a que foi | 0 | ok
```

A query que foi para produção abre o JSON e filtra pelo tamanho do disco. Deixei a lição escrita na documentação: toda regra de cobrança reescrita em SQL é conferida contra o código original no caso de borda.

## Pools de recursos, desenhados duas vezes

Os pools vieram do jeito que o time comercial vende: o MSP contrata um bloco de CPU, memória e disco por um preço mensal negociado, e as VMs dele rodam dentro desse bloco.

Eu desenhei como um plano de dados de celular. Nenhuma VM pertenceria a um pool, a frota inteira consumiria do teto automaticamente, e o que passasse dele seria cobrado por cima. Mais cedo, naquela mesma sessão, eu tinha escolhido associação explícita, e eu mesmo voltei atrás porque queria que o sistema gerenciasse tudo.

No fim daquele dia eu sentei com o stakeholder e joguei fora o núcleo do desenho: o preenchimento automático e as oito decisões construídas em cima dele. O preenchimento automático tinha um custo que eu subestimei. Quando a frota passava do teto, toda VM ficava meio coberta e meio cobrada no mesmo dia, e ninguém conseguia responder a pergunta que o MSP mais faz: quanto essa VM me custa?

```diagram wide No primeiro desenho toda VM acabava meio coberta; no que foi para produção, cada VM é coberta inteira, cobrada a preço de tabela ou recusada
<svg viewBox="0 0 720 316">
  <title>Pools de recursos, primeiro desenho e desenho entregue</title>
  <edge d="M178 104 V136" class="warn" packet="1.6"/>
  <edge d="M178 196 V228" class="bad" packet="1.6" delay="0.8"/>
  <edge d="M542 104 V128" class="ok" packet="1.4"/>
  <group x="8" y="20" w="340" h="288" label="Primeiro desenho: plano de dados" icon="warning" class="warn"/>
  <node x="28" y="48" w="300" h="56" icon="server" label="Frota inteira" sub="nenhuma VM pertence a um pool" class="muted"/>
  <node x="28" y="140" w="300" h="56" icon="box" label="Teto do pool" sub="preenchido automaticamente" class="warn"/>
  <node x="28" y="232" w="300" h="56" icon="warning" label="Acima do teto" sub="toda VM meio coberta, meio cobrada" class="bad"/>
  <group x="372" y="20" w="340" h="288" label="Entregue: pools explícitos" icon="check" class="ok"/>
  <node x="392" y="48" w="300" h="56" icon="box" label="Pool: preço fixo" sub="a VM entra na criação e pode mudar" class="accent"/>
  <node x="392" y="132" w="300" h="48" icon="check" label="VM no pool" sub="coberta inteira" class="ok"/>
  <node x="392" y="188" w="300" h="48" icon="server" label="VM fora do pool" sub="cobrada a preço de tabela" class="c1"/>
  <node x="392" y="244" w="300" h="48" icon="cross" label="VM que não cabe" sub="recusada na criação ou no resize" class="bad"/>
</svg>
```

Na segunda rodada a VM entra num pool de forma explícita, na criação, e o MSP pode mudar depois ou deixar ela de fora. Uma VM que não cabe é recusada, na criação e no resize, então cada VM é coberta inteira ou não é coberta. Uma VM parada continua ocupando o lugar dela, porque ligar uma VM de novo nunca pode falhar por motivo comercial. O pool não vence, e cancelar encerra ele no fim do mês de cobrança.

Meu controle de admissão tinha uma race: ele rodava antes da transação de escrita, então duas VMs criadas no mesmo instante podiam pegar o último espaço livre. No dia seguinte um colega que cuida da criação de VMs moveu o controle para dentro da transação de criação, com lock de linha, e ele também construiu o seletor de pool no fluxo de criação a partir do brief e do protótipo que eu escrevi. Os pools também trocaram seis preços globais em float por uma tabela de preço versionada, gerenciada num backoffice novo.

## O dia custava o último tamanho

Conferindo as regras do pool contra o código, eu li como o motor precificava um único dia: ele cobrava a VM pelo tamanho com que ela terminava o dia. Sobe às 00h05, desce às 23h55, e o dia inteiro custa o tamanho pequeno. Cobrava a menos, qualquer um podia explorar, e atingia todo MSP, com pool ou sem.

Hoje um dia é cobrado pelo pico sustentado: para cada recurso, o maior tamanho que ficou de pé por pelo menos uma hora. Um resize desfeito em minutos não custa nada, e se nenhum tamanho dura uma hora, o dia volta a usar o tamanho do fim do dia. Por que uma hora? Porque o MSP precisa conseguir explicar a regra para o cliente dele numa frase, e eu aceitei que ela pende a favor do cliente.

```diagram wide Um dia real de um backup de produção: a regra antiga cobrava o tamanho com que a VM terminava o dia, a nova cobra o pico que durou uma hora
<svg viewBox="0 0 720 268">
  <title>O dia de uma VM na regra do último tamanho e na regra do pico sustentado</title>
  <line x1="60" y1="164" x2="660" y2="164" class="muted"/>
  <rect x="60" y="114" width="600" height="50" class="fill c1"/>
  <rect x="518" y="38" width="38" height="126" class="fill accent"/>
  <text x="76" y="144" class="sm">8 vCPU, 12 GB na maior parte do dia</text>
  <text x="508" y="56" class="sm end b">12 vCPU, 128 GB por 91 min</text>
  <text x="508" y="74" class="sm end muted">pelo menos 1 hora, então conta</text>
  <text x="60" y="182" class="sm mid muted">00h</text>
  <text x="210" y="182" class="sm mid muted">06h</text>
  <text x="360" y="182" class="sm mid muted">12h</text>
  <text x="510" y="182" class="sm mid muted">18h</text>
  <text x="660" y="182" class="sm mid muted">24h</text>
  <node x="40" y="200" w="310" h="56" icon="cross" label="Regra antiga: último tamanho" sub="cobra 8 vCPU, 12 GB" class="bad"/>
  <node x="370" y="200" w="310" h="56" icon="check" label="Regra nova: pico sustentado" sub="cobra 12 vCPU, 128 GB" class="ok"/>
</svg>
```

Antes de mexer no código, eu rodei a regra nova contra um backup de produção. De todos os dias em que uma VM mudou de tamanho mais de uma vez, 2 teriam sido cobrados diferente, e nenhuma fatura fechada mudou. Deixei o fix num commit só dele, separado da lógica de pool, para ele ser revisado como uma correção de dinheiro por si só, e ele entrou antes dos pools.

Faturamento e pools saíram juntos no release de setembro, 20 dias depois da primeira sessão de design.

## Outubro: um motor só

Setembro ainda deixou dois jeitos de calcular dinheiro, o motor incremental antigo e o meu novo, e em outubro eu removi o antigo. O desconto de parceiro agora é cobrado uma vez só, no fechamento, sobre o subtotal bruto, e fechar um mês congela os totais em colunas de verdade que apontam para a versão exata da tabela de preço e dos termos que a fatura usou.

Esse trabalho achou mais um bug de dinheiro. O job do dia 1 liberava as VMs de um pool cancelado antes de congelar o mês, então o mês fechado cobrava o pool e também cobrava as mesmas VMs por uso. Hoje a cobertura é lida do histórico no instante em que o mês fecha.

O stakeholder tinha mais um requisito: o painel antigo, ainda em produção, não podia quebrar. Escrevi um contrato de retrocompatibilidade com um teste de contrato de 14 casos, e mesmo assim quebrei. Um rename meu numa mudança vizinha fez o painel antigo parar de salvar, sem erro nenhum, uma configuração de inadimplência e quebrou o modal de inadimplência dele, e um colega pegou isso em staging.

## Como eu trabalhei com o agente

Construí isso com um agente de código. O design aconteceu em sessões longas de entrevista, em que o agente percorre a árvore de decisões e contesta, e foi numa delas que apareceu o exemplo da fatura de julho saindo como junho. Eu decidia, o agente escrevia, e eu revisava e mandava de volta. Um agente de pesquisa inventou dois fatos sobre o schema, e por isso, desde então, nenhuma afirmação entra na documentação sem arquivo e linha, venha de um agente ou de mim.

## O que ainda está aberto

Os valores de uma fatura fechada estão congelados, mas o emissor e o destinatário ainda são lidos ao vivo, então um rebranding ainda muda o cabeçalho de uma fatura antiga. O snapshot congelado também guarda o dinheiro como número comum, e é a única falha no caminho decimal da tabela de preço até a tela.

## O que eu levo deste projeto

- Audite o seu próprio plano no dia seguinte a escrever. O meu errou 6 das 24 afirmações sobre o backend.
- Passe os seus próprios fixes pelo teste de paridade primeiro. A query que cobrava a menos era a que eu tinha prescrito.
- Deixe quem vende o produto quebrar o modelo cedo. Meus pools de plano de dados duraram um dia.
- Escolha regras de cobrança que o cliente consiga repetir numa frase, e diga para que lado elas pendem.
