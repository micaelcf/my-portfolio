O EF Harness é um plugin open source que eu criei para o Claude Code e o omp, e que impede um agente de código de construir bem a coisa errada. Ele passa uma feature por cinco etapas: as decisões fecham antes de qualquer código, cada check diz qual teste prova ele, e uma auditoria hostil lê a feature inteira antes de alguém dizer que acabou. No [CliniPay](/pt/projects/clinipay), a primeira feature que passou pelas cinco etapas, 247 checks ganharam uma prova nomeada, e duas de três rodadas de auditoria reprovaram em vazamentos reais antes da terceira aprovar. Um builder numa feature real de 10 fatias carrega uns 4 mil tokens pela estimativa, contra uns 15 mil antes.

Um agente de código que recebe um requisito que ninguém decidiu não para para perguntar. Ele escolhe algo plausível, implementa bem, escreve testes que concordam com a própria escolha e avisa que terminou. A suíte fica verde e a feature continua fazendo a coisa errada, porque ninguém decidiu qual era a certa, e você descobre no code review ou, pior, pela pessoa que está usando.

Eu criei o EF Harness para isso parar de acontecer nas minhas features: ele transforma os erros previsíveis do agente em gates. Eu desenhei o método, tomei todas as decisões e mantenho o projeto, e construí tudo com um agente de código. EF quer dizer edge-feature, um nome ruim, que agora é o prefixo de todos os comandos.

## Começou como quatro comandos privados

Em agosto de 2026 eu estava construindo uma feature no trabalho e queria um jeito melhor de entregar features. O meu fluxo já era uma corrente: uma issue no Jira, uma sessão de grill com uma skill open source de entrevista, specs, um discovery contra o repositório, a implementação e um handoff. Naquela semana eu transformei os passos em quatro comandos privados no meu setup do omp e usei por um mês em features do trabalho e em projetos pessoais.

Em 9 de setembro eu sentei para redesenhar. Eu discuto o design com o agente, eu decido, ele escreve, e eu reviso e devolvo. A primeira coisa que ele fez foi inverter o pipeline, com o grill como um passo dentro do discovery, sendo que o grill vem primeiro, no nível de produto, antes de alguém ler um repositório. Depois ele começou a editar as skills enquanto a gente ainda estava discutindo, então mandei reverter tudo. Mais para frente eu recusei o primeiro rascunho dele para a etapa de implementação e apontei para uma skill open source que já fazia o que eu queria.

O meu time usa Claude Code e eu uso omp, então nada podia depender de um recurso que só o omp tem: cada etapa é um slash command simples mais uma skill que o modelo consegue acionar sozinho. Também tinha que funcionar em qualquer repositório, então cada repo declara os próprios comandos de teste e gates num bloco de bindings no rulebook dele, e o harness nunca inventa um comando. O projeto ficou público em 28 de setembro com licença MIT, depois de eu conferir que nada dos meus empregadores tinha vazado, e a v0.1.0 saiu em 2 de outubro.

```diagram wide Duas etapas rodam uma vez por feature e três rodam em cada repositório, e essas três devolvem o que aprendem para o RFC e o PRD
<svg viewBox="0 0 720 324">
  <title>As cinco etapas do EF e o ciclo de correções</title>
  <edge d="M172 82 H194" class="c2" packet="1.6"/>
  <edge d="M240 112 V224" class="c2" packet="1.6" delay="0.4"/>
  <edge d="M348 260 H370" class="c1" packet="1.6" delay="0.8"/>
  <edge d="M524 260 H546" class="c1" packet="1.6" delay="1.2"/>
  <edge d="M172 260 H194" class="c5 dash"/>
  <edge d="M664 228 V116" class="ok" packet="1.6" delay="1.6"/>
  <edge d="M590 228 V166 H310 V116" class="warn dash" label="corrige no lugar" lx="520" ly="166"/>
  <edge d="M449 228 V166" class="warn dash" head="none"/>
  <edge d="M310 228 V166" class="warn dash" head="none"/>
  <group x="10" y="28" w="350" h="104" label="Uma vez por feature" icon="doc" class="c2"/>
  <node x="22" y="52" w="150" h="60" icon="chat" label="Grill" sub="fecha decisões" class="c2"/>
  <node x="198" y="52" w="150" h="60" icon="doc" label="Docs" sub="RFC + PRD" class="c2"/>
  <node x="550" y="52" w="160" h="60" icon="rocket" label="Entregue" sub="com um contrato" class="ok"/>
  <group x="10" y="196" w="700" h="116" label="Por repositório" icon="code" class="c1"/>
  <node x="22" y="228" w="150" h="64" icon="list" label="Ready" sub="rulebook checado" class="c5"/>
  <node x="198" y="228" w="150" h="64" icon="search" label="Discovery" sub="docs vs código" class="c1"/>
  <node x="374" y="228" w="150" h="64" icon="test" label="Implement" sub="checks + provas" class="c3"/>
  <node x="550" y="228" w="150" h="64" icon="shield" label="Audit" sub="o único gate" class="c4"/>
  <step n="1" x="22" y="52" class="c2"/>
  <step n="2" x="198" y="52" class="c2"/>
  <step n="3" x="198" y="228" class="c1"/>
  <step n="4" x="374" y="228" class="c3"/>
  <step n="5" x="550" y="228" class="c4"/>
</svg>
```

## Cada decisão carrega a condição que reabre ela

O grill faz uma pergunta de cada vez. Por que não mandar todas juntas? Porque com dez perguntas na tela o humano começa a correr pela lista, e esse humano sou eu. Cada pergunta se apoia em algo que o agente leu, traz de 2 a 4 opções reais com os custos de cada uma e vem com uma recomendação que eu posso recusar.

Cada decisão fechada registra o grau de evidência, a opção que perdeu, a premissa mais arriscada e uma condição `Would reopen if`. Os docs da feature (um RFC, um PRD e um índice) são escritos a partir desses registros, e um valor que falta é perguntado, nunca inventado. Em cada repositório, o discovery confere cada âncora de código que os docs citam e marca como `VERIFIED`, `MOVED`, `CHANGED` ou `FICTION`. Quando uma âncora falsa bate com a condição de reabertura de uma decisão, a decisão reabre pelos termos que ela mesma definiu, e ninguém precisa discutir se aquilo importa.

As etapas 3, 4 e 5 têm a instrução de corrigir o RFC e o PRD no lugar, para o próximo repositório construir em cima do que foi entregue. Essa parte é só uma instrução: nada falha se um agente pular, e eu deixei assim para a auditoria continuar sendo sobre código.

## Cada check diz qual teste resolve ele

Antes de qualquer código, a etapa de implementação escreve os checks, e cada um diz qual teste resolve ele pelo exit code. A skill recusa um check vago, porque um check vago vira uma asserção vaga que passa. Depois uma varredura passa por 13 requisitos que ninguém escreve, como autorização, idempotência, concorrência e o contrato de erros, e exige uma resposta para cada um, mesmo que a resposta seja "já coberto por X". Os builders trabalham em fatias paralelas, com um dono para cada conjunto de arquivos.

O único gate depois do build é a auditoria. Um agente novo pega a feature inteira e assume que ela está errada até o código provar o contrário, caçando o que uma suíte verde esconde, como um teste que continuaria passando se o comportamento voltasse atrás. Eu já tinha agentes inspetores de QA no trabalho e fiquei tentado a encadear eles antes da auditoria. Deixei de fora, porque o valor deles subiu para a varredura, onde agir em cima de um achado é barato, e também deixei de fora um júri de agentes votando nas respostas, porque quem decide o produto sou eu.

## Eu quebrei a minha própria regra de "só markdown"

A v0.1 era só markdown, de propósito. Em outubro eu quis uma skill que deixa qualquer repo pronto para agentes, e o rulebook (`AGENTS.md` ou `CLAUDE.md`) é justamente o arquivo que o agente segue à risca mesmo quando ele cita arquivos que mudaram de lugar e regras que nada confere. Texto não pega isso, então eu larguei a regra. A v0.2 trouxe um checker em Node sem dependências, o `ef-check`, que cada repo que adere copia para dentro, e um hook de edição que roda ele depois de cada edição de markdown do agente, então uma citação quebrada volta no mesmo turno que escreveu ela.

Eu calibrei ele num projeto meu, um repo com 76 ADRs. A primeira execução falhou com 67 erros, a maioria ADRs antigos citando arquivos que mudaram de lugar depois, o que é normal num registro histórico. Uma allowlist de três linhas marcou os ADRs como registros e dois arquivos como apagados de propósito, e os 5 erros que sobraram eram todos reais.

```diagram wide 67 erros na primeira execução, 5 depois de uma allowlist de três linhas, e todos os cinco eram problemas reais
<svg viewBox="0 0 720 300">
  <title>Calibrando o ef-check num repo com 76 ADRs</title>
  <edge d="M160 161 H196" class="c5" packet="1.6"/>
  <edge d="M370 161 C390 161 384 53 404 53" class="ok" packet="2" delay="0.6"/>
  <edge d="M370 161 C390 161 384 107 404 107" class="ok"/>
  <edge d="M370 161 H404" class="ok"/>
  <edge d="M370 161 C390 161 384 215 404 215" class="ok"/>
  <edge d="M370 161 C390 161 384 269 404 269" class="ok"/>
  <node x="10" y="113" w="150" h="96" icon="cross" label="67 erros" sub="primeira execução" class="bad"/>
  <node x="200" y="113" w="170" h="96" icon="filter" label="Allowlist de 3 linhas" sub="ADRs como registro" class="c5"/>
  <text x="408" y="18" class="caps ok">5 erros restantes, todos reais</text>
  <node x="408" y="30" w="304" h="46" icon="check" label="Caminho velho no glossário" sub="o checker do próprio repo não viu" class="ok"/>
  <node x="408" y="84" w="304" h="46" icon="check" label="Um rulebook de 499 linhas" sub="sempre carregado, o limite é 200" class="ok"/>
  <node x="408" y="138" w="304" h="46" icon="check" label="Uma invariante sem check" sub="uma regra que nada confere" class="ok"/>
  <node x="408" y="192" w="304" h="46" icon="check" label="CLAUDE.md não carrega AGENTS.md" sub="as duas ferramentas só leem o CLAUDE.md" class="ok"/>
  <node x="408" y="246" w="304" h="46" icon="check" label="Nenhum bloco de bindings" sub="nenhum gate declarado" class="ok"/>
</svg>
```

O que me surpreendeu foi um achado sobre as próprias ferramentas. Quando `CLAUDE.md` e `AGENTS.md` ficam lado a lado, tanto o Claude Code quanto o omp carregam só o `CLAUDE.md`, então o `AGENTS.md` de 491 linhas daquele repo nunca era carregado sozinho, e as duas ferramentas vinham ignorando o meu rulebook. Agora um `CLAUDE.md` ao lado de um `AGENTS.md` tem que importar ele.

## Fatias em paralelo: dez builders, um checklist de 560 linhas

Com um arquivo de checklist por feature, cada builder paralelo carregava os checks de todas as outras fatias, o contrato inteiro e o histórico. Eu reclamei que esses arquivos estavam indo para 1.200 linhas e queria dividir por fase. O agente mediu em tokens numa feature real com 10 fatias e 60 checks: o arquivo de 560 linhas custava uns 15 mil tokens por builder, e os checks do próprio builder eram entre 160 e 580 desses. Dividir por fase não resolvia, então ele propôs dividir por leitor, e eu fiquei com essa ideia em vez da minha.

Cada pasta de feature agora tem um índice, um arquivo de contrato por assunto, um arquivo por fatia com o que ela possui e o que ela lê, e um log append-only. O checker protege a divisão: ele falha com um id de check duplicado, um check sem prova, um alvo de `Reads:` que não existe ou um caminho com dois donos. A v0.2.0 saiu em 21 de outubro com esse layout como breaking change.

```chart Estimativa feita num checklist real com 10 fatias e 60 checks, menor é melhor
title: Tokens que um leitor carrega antes de começar
unit: tokens
Um arquivo, todo builder | 15.300 | bad
Dividido, um builder | 4.000 | accent
Dividido, a fatia que escreve o schema | 7.200
Dividido, o lead | 1.500
```

## CliniPay, a primeira execução completa

O primeiro projeto que eu passei pelas cinco etapas foi o CliniPay, um sistema de pré-aprovação em que o paciente de uma clínica recebe ofertas de financiamento de quatro financeiras simuladas, construído entre 27 e 30 de outubro. Ele terminou com 247 checks com prova nomeada em 13 fatias, e a auditoria reprovou duas vezes antes de aprovar.

A rodada 1 achou a página pública mostrando o valor máximo aprovável, que era a renda do paciente vezes dez, então qualquer pessoa conseguia descobrir a renda. Ela também achou a stack de produção publicando o Postgres em todas as interfaces de rede. A rodada 2 achou uma regressão na correção desse segundo problema, uma variável aninhada que versões antigas do podman-compose não conseguem ler, e duas correções que tinham ficado pela metade.

A rodada 2 também pegou o momento para o qual eu criei a condição de reabertura. No grill eu tinha decidido por um circuit breaker por financeira, com "reabre se aparecerem disparos falsos em modo normal". Depois das correções da rodada 1, 10 testes end-to-end falharam porque o breaker de uma financeira simulada abria com tráfego comum. A auditoria apontou que a condição tinha disparado: com a taxa real de falha daquela financeira, 16 ou mais falhas em 20 chamadas tinham uns 7% de chance, e o RFC tinha assumido 5,6 em um milhão. O RFC foi corrigido, e o limite voltou para mim como pergunta em aberto.

```diagram wide A auditoria reprovou duas vezes antes de aprovar, e foi na rodada 2 que uma decisão registrada se reabriu sozinha
<svg viewBox="0 0 720 272">
  <title>Três rodadas de auditoria no CliniPay</title>
  <edge d="M220 140 H241" class="c4" packet="1.6"/>
  <edge d="M460 140 H481" class="c4" packet="1.6" delay="0.8"/>
  <group x="5" y="26" w="215" h="236" label="Rodada 1: FAIL" icon="cross" class="bad"/>
  <node x="15" y="52" w="195" h="58" icon="eye" label="Renda vazada" sub="renda × 10, em público" class="bad"/>
  <node x="15" y="122" w="195" h="58" icon="database" label="Banco exposto" sub="em toda interface" class="bad"/>
  <group x="245" y="26" w="215" h="236" label="Rodada 2: FAIL" icon="cross" class="bad"/>
  <node x="255" y="52" w="195" h="58" icon="bug" label="Correção regrediu" sub="podman antigo quebra" class="bad"/>
  <node x="255" y="122" w="195" h="58" icon="warning" label="Correções parciais" sub="2 de 11 achados" class="warn"/>
  <node x="255" y="192" w="195" h="58" icon="refresh" label="Decisão reaberta" sub="breaker abre no normal" class="accent"/>
  <group x="485" y="26" w="215" h="236" label="Rodada 3: PASS" icon="check" class="ok"/>
  <node x="495" y="52" w="195" h="58" icon="check" label="Tudo corrigido" sub="2 últimos logo depois" class="ok"/>
  <node x="495" y="192" w="195" h="58" icon="doc" label="RFC corrigido" sub="o limite volta para mim" class="ok"/>
  <edge d="M450 221 H491" class="accent dash"/>
</svg>
```

## Onde está hoje

A v0.3.0 saiu em 9 de novembro com o `/ef:to-jira`, que monta um rascunho com um conjunto pequeno de issues de produto no Jira a partir de uma feature e só envia pelas minhas próprias ferramentas de Jira depois que eu aprovo. Eu uso ele em tickets reais do trabalho desde 16 de novembro. Construir ele também achou um bug entre duas etapas minhas: a de docs mandava os repos adicionarem uma chave `language:`, e o `ef-check` recusava.

A adoção é pequena, 5 estrelas e nenhum fork. Quem usa de verdade até agora sou eu, com umas 30 features passadas por ele nos meus repositórios. A economia de tokens é uma estimativa feita num checklist só, a calibração de 67 para 5 rodou uma vez num repo só, e o `ef-check` confere a estrutura de um rulebook e de um checklist, nunca se uma feature está correta.

## Inspirações

O EF Harness adapta ideias destas skills e templates open source:

- [grill-me](https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me) e [prototype](https://github.com/mattpocock/skills/tree/main/skills/engineering/prototype), do Matt Pocock
- [tlc-implement](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28development%29/tlc-implement), [the-jury](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28decision-making%29/the-jury) e [create-rfc](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28creation%29/create-rfc), do agent-skills do Tech Leads Club
- [write-prd](https://github.com/phuryn/pm-skills/blob/main/pm-execution/commands/write-prd.md), do pm-skills do Paweł Huryn, e o [template de PRD do Product Compass](https://www.productcompass.pm/p/prd-template)

## O que eu levaria adiante

- Anote o que reabriria cada decisão na hora em que você toma ela. No CliniPay essa condição disparou de verdade e apontou exatamente a decisão que precisava ser revista.
- Entregue a feature inteira para um revisor hostil, e nunca deixe um builder verificar a própria fatia. As duas rodadas reprovadas pegaram coisas que a suíte verde escondia.
- Escreva código determinístico só onde texto continua falhando. Um rulebook citando um arquivo que mudou de lugar é um caso que texto não ganha, e o resto do harness continua sendo markdown.
