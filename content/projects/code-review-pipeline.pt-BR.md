Criei um pipeline de code review com IA para os produtos da Starti, entre eles o EdgeDNS e a Vituax, que entrega ao time só os achados que importam. Ele roda 11 etapas em seis fases: seis agentes leem o merge request em paralelo, um por vertical (corretude, segurança, design, convenções, aderência à issue do Jira e legibilidade), e um filtro só mantém um achado quando a confiança passa da barra da severidade dele, de 50 para um blocker a 85 para um nitpick. Em oito runs medidos ele manteve 67 dos 202 achados levantados, e num merge request de 254 arquivos barrou endpoints de relatório que deixavam um usuário restrito a poucos clientes ler os relatórios de todos.

Um merge request que revisei em julho mexia em 254 arquivos, contando o código gerado. Lá no meio, um conjunto de endpoints de relatório ignorava quais clientes o usuário podia ver, então um usuário restrito a poucos clientes conseguia ler os relatórios de todos os clientes da conta. Um humano cansado passa batido por isso num diff desse tamanho, e uma leitura ingênua por IA até encontra, só que enterrado no meio de um monte de comentário que ninguém quer ler.

Eu reviso merge requests de vários colegas em três produtos da Starti: o EdgeDNS, um produto de segurança de rede e a Vituax. Ninguém me pediu um pipeline de review. Comecei por conta própria em maio de 2026, já rodei mais de 130 reviews com ele desde então (contando os re-reviews), e em julho mostrei para o time, que passou a usar também. Esta é principalmente a história da v4, a versão em que parei de pedir para uma nota só responder duas perguntas.

## Uma nota fazendo dois trabalhos

Até a v3, o pipeline tinha cinco agentes divididos por onde eles olhavam: as convenções do CLAUDE.md do repo, uma busca de bugs no diff, o histórico do git, os comentários de merge requests anteriores e os comentários no código. Depois cada achado ganhava o próprio agente de pontuação, uma nota de 0 a 100, e tudo abaixo de 80 era cortado. Severidade baixa nem entrava no relatório.

Esse número único respondia duas perguntas: o achado é real, e ele importa? A própria rubrica dava 50 para um achado real mas pequeno, então uma correção de legibilidade certa morria no corte junto com os falsos positivos. Segurança ficava fora do escopo a não ser que as regras do repo pedissem, ninguém olhava a issue do Jira, e a busca de bugs tinha ordem de ficar só no diff. O diff sozinho não diz se uma rota nova pula uma checagem de autorização que todas as rotas irmãs fazem. E ainda gravava os arquivos temporários em `/tmp`, que a minha máquina Windows não tem.

## Dez requisitos, depois seis verticais

Em 24 de julho sentei para resolver isso. Escrevi dez requisitos para a próxima versão, de checagens explícitas do que fazer e do que não fazer até o código exato a mudar, e o que eu mais queria: um colega tem que ficar feliz de receber cada comentário. Pedi para o agente auditar a v3 contra essa lista, a gente passou pelas lacunas uma por uma, e três dias depois a v4 estava rodando.

A maior mudança está em como o trabalho é dividido. A v4 tem seis agentes de review, um por vertical em vez de um por fonte: corretude, segurança e exposição de dados, design e complexidade, as convenções do repo, aderência à issue do Jira e legibilidade. Cada vertical vem com uma lista do que apontar e do que ignorar, e os seis leem a mudança em paralelo. O agente que lia comentários de merge requests anteriores saiu, porque quase nunca achava nada.

Contando de ponta a ponta, a skill roda 11 etapas em seis fases. A triagem para cedo quando o merge request está fechado, em draft, é trivial ou já foi revisado, e o contexto junta o diff, a issue do Jira, as regras do CLAUDE.md e os falsos positivos conhecidos. Depois os seis agentes leem em paralelo, e os achados deles são juntados e deduplicados. Um único agente pontua a lista inteira, o filtro corta, e cada sobrevivente é conferido contra o código de verdade antes de o pipeline confirmar que o merge request não mudou durante a execução. As duas últimas etapas escrevem o review e oferecem postar os comentários.

```diagram wide A v4 em seis fases e 11 etapas: seis agentes, um por vertical, leem a mudança em paralelo, e um único filtro decide o que sobrevive
<svg viewBox="0 0 720 340">
  <title>O pipeline de review da v4, da triagem à entrega</title>
  <edge d="M83 96 V146" class="c1" packet="1.6"/>
  <edge d="M158 178 H176" class="c1" packet="1.6" delay="0.4"/>
  <edge d="M484 52 H504" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M610 80 V96" class="accent"/>
  <edge d="M610 156 V172" class="accent"/>
  <edge d="M610 232 V248" class="accent" packet="1.6" delay="1.2"/>
  <node x="8" y="40" w="150" h="56" icon="filter" label="Triagem" sub="para cedo" class="c1"/>
  <node x="8" y="150" w="150" h="56" icon="search" label="Contexto" sub="diff, issue, regras" class="c1"/>
  <group x="180" y="24" w="304" h="268" label="Seis verticais em paralelo" icon="robot" class="c2"/>
  <node x="192" y="56" w="134" h="56" icon="bug" label="Corretude" sub="lógica, erros" class="c2"/>
  <node x="338" y="56" w="134" h="56" icon="shield" label="Segurança" sub="exposição" class="c4"/>
  <node x="192" y="136" w="134" h="56" icon="layers" label="Design" sub="complexidade" class="c2"/>
  <node x="338" y="136" w="134" h="56" icon="list" label="Convenções" sub="regras do repo" class="c2"/>
  <node x="192" y="216" w="134" h="56" icon="check" label="Aderência" sub="à issue" class="c2"/>
  <node x="338" y="216" w="134" h="56" icon="eye" label="Legibilidade" sub="nomes, clareza" class="c2"/>
  <node x="508" y="24" w="204" h="56" icon="merge" label="Consolida" sub="junta, deduplica" class="c3"/>
  <node x="508" y="100" w="204" h="56" icon="filter" label="Nota e filtro" sub="corte por rótulo" class="accent"/>
  <node x="508" y="176" w="204" h="56" icon="search" label="Verifica na fonte" sub="arquivos reais no head" class="ok"/>
  <node x="508" y="252" w="204" h="56" icon="chat" label="Entrega" sub="review e comentários" class="c5"/>
  <step n="1" x="22" y="40" class="c1"/>
  <step n="2" x="22" y="150" class="c1"/>
  <step n="3" x="470" y="24" class="c2"/>
  <step n="4" x="522" y="100"/>
  <step n="5" x="522" y="176" class="ok"/>
  <step n="6" x="522" y="252" class="c5"/>
  <text x="360" y="332" class="sm mid muted">Agentes rápidos fazem triagem e contexto; agentes de review leem a mudança. Todos só leem.</text>
</svg>
```

Desde novembro a skill roda com specs escritas e alguns scripts em Python em volta, e cada agente recebe uma worktree destacada no head de cada branch que a tarefa toca, então um review acompanha uma tarefa do Jira por vários merge requests e repos. E um único agente pontua a lista inteira numa chamada só, enquanto a v3 subia um agente por achado.

## Confiança e severidade, pontuadas separadas

Agora quem pontua responde uma pergunta só, se o achado é real, de 0 a 100, depois de abrir o arquivo citado no head. O rótulo responde a outra. Um achado entra no relatório quando a confiança passa do corte do rótulo dele, e os cortes são assimétricos de propósito.

```diagram wide O corte depende do custo de errar: um blocker precisa de 50, um nitpick precisa de 85
<svg viewBox="0 0 720 296">
  <title>Confiança que cada rótulo precisa para aparecer num review</title>
  <text x="8" y="24" class="caps muted">Rótulo</text>
  <text x="160" y="24" class="caps muted">Confiança para aparecer</text>
  <text x="592" y="24" class="sm mid muted">v3: corte único em 80</text>
  <rect x="160" y="40" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="78" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="116" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="154" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="192" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="230" width="540" height="24" rx="6" class="zone"/>
  <rect x="430" y="40" width="108" height="24" rx="6" class="fill c2"/>
  <rect x="538" y="40" width="162" height="24" rx="6" class="fill bad"/>
  <rect x="484" y="78" width="216" height="24" rx="6" class="fill c2"/>
  <rect x="538" y="116" width="162" height="24" rx="6" class="fill c3"/>
  <rect x="592" y="154" width="108" height="24" rx="6" class="fill c1"/>
  <rect x="619" y="192" width="81" height="24" rx="6" class="fill c5"/>
  <rect x="646" y="230" width="54" height="24" rx="6" class="fill ok"/>
  <text x="8" y="57" class="b bad">blocker</text>
  <text x="8" y="95" class="b c2">question</text>
  <text x="8" y="133" class="b c3">issue</text>
  <text x="8" y="171" class="b c1">suggestion</text>
  <text x="8" y="209" class="b c5">nitpick</text>
  <text x="8" y="247" class="b ok">praise</text>
  <text x="424" y="57" class="sm b end">50</text>
  <text x="484" y="57" class="sm mid c2">como pergunta</text>
  <text x="646" y="57" class="sm mid bad">blocker</text>
  <text x="478" y="95" class="sm b end">60</text>
  <text x="532" y="133" class="sm b end">70</text>
  <text x="586" y="171" class="sm b end">80</text>
  <text x="613" y="209" class="sm b end">85</text>
  <text x="640" y="247" class="sm b end">90</text>
  <line x1="592" y1="32" x2="592" y2="262" class="dash muted"/>
  <text x="160" y="284" class="sm muted">0</text>
  <text x="430" y="284" class="sm mid muted">50</text>
  <text x="700" y="284" class="sm end muted">100</text>
</svg>
```

Deixar passar um blocker custa caro, então um blocker aparece com 50. Um nitpick errado gasta a credibilidade de quem revisa e não compra nada, então um nitpick precisa de 85, mais exigente que o 80 único da v3. Um blocker entre 50 e 69 sai como pergunta, com a severidade junto, para que um blocker incerto chegue ao autor como pergunta e não como acusação. Os primeiros números saíram da sessão com o agente e eu mantive, e cinco meses depois eles continuam iguais.

## O que o filtro faz em runs reais

Contei oito runs de primeira rodada da v4, no EdgeDNS e na Vituax. Os seis agentes levantaram 202 achados, a deduplicação juntou em 162, o filtro de confiança deixou passar 69, e a verificação na fonte derrubou mais dois.

```chart Dois em cada três achados nunca chegam a um colega, e quase todo o corte acontece no filtro
title: Achados em cada etapa, 8 runs da v4
unit: achados
Levantados pelos seis agentes | 202
Depois da deduplicação | 162 | c3
Passaram no filtro de confiança | 69 | accent
Mantidos após a verificação | 67 | ok
```

Eu esperava que a verificação fosse a etapa mais rígida, e ela derrubou só dois. Isso acontece porque quem pontua já abre o código-fonte antes de dar a nota, então a maior parte da checagem fica ali. O filtro é exigente nos lugares certos: os 4 blockers passaram, e só 13 de 54 nitpicks. E 22 dos 69 sobreviventes tinham confiança abaixo de 80, então o corte único da v3 teria jogado fora mais ou menos um terço do que sobreviveu.

## O blocker com confiança 92

Voltando aos 254 arquivos. Aquele merge request estava no primeiro lote que a v4 revisou, em 27 de julho. O agente de segurança viu que os endpoints de relatório recebiam só a conta, e o código de relatório resolvia todos os clientes dela. A checagem de permissão olhava o papel do usuário e nunca o escopo de clientes. Quem pontua verificou isso na fonte e deu 92.

```diagram wide O vazamento e a correção: o escopo de clientes agora vai junto com a requisição, e um cliente fora dele nem existe para quem chama
<svg viewBox="0 0 720 280">
  <title>Endpoints de relatório antes e depois da correção de controle de acesso</title>
  <text x="8" y="24" class="caps bad">Antes do review</text>
  <text x="8" y="146" class="caps ok">Depois da correção</text>
  <edge d="M178 66 H218" class="c1" packet="1.6"/>
  <edge d="M442 66 H486" class="bad" packet="1.6" delay="0.5"/>
  <edge d="M178 196 H218" class="c1" packet="1.6" delay="0.8"/>
  <edge d="M442 196 C466 196 466 175 486 175" class="ok" packet="1.6" delay="1.2"/>
  <edge d="M442 196 C466 196 466 241 486 241" class="warn"/>
  <node x="8" y="36" w="170" h="60" icon="user" label="Usuário restrito" sub="vê 2 clientes" class="c1"/>
  <node x="222" y="36" w="220" h="60" icon="chart" label="Relatórios" sub="só recebem a conta" class="c2"/>
  <node x="490" y="36" w="222" h="60" icon="warning" label="Todos os clientes" sub="da conta" class="bad"/>
  <node x="8" y="166" w="170" h="60" icon="user" label="Usuário restrito" sub="vê 2 clientes" class="c1"/>
  <node x="222" y="166" w="220" h="60" icon="lock" label="Relatórios" sub="o escopo vai junto" class="c2"/>
  <node x="490" y="150" w="222" h="50" icon="check" label="Clientes permitidos" sub="só os 2 que ele vê" class="ok"/>
  <node x="490" y="216" w="222" h="50" icon="eye" label="Qualquer outro" sub="responde 404" class="warn"/>
</svg>
```

Postei só esse blocker. O pipeline tinha outros 14 achados naquele merge request, e eles ficaram no meu relatório, porque uma mudança de 254 arquivos com um buraco de segurança precisa do autor olhando para o buraco. O autor subiu a correção uma semana depois: o escopo vai junto com a requisição em campos que o cliente não consegue preencher, usuários restritos recebem só os clientes permitidos, e um cliente fora do escopo responde 404 em vez de 403, para ninguém descobrir que ele existe. O re-review no mesmo dia marcou o blocker como resolvido, e a correção saiu no release de setembro.

Só que o re-review também aceitou uma coisa que não devia. A exportação em PDF ainda renderizava com acesso total fixo no código, e o re-review chamou isso de correto. Eu já tinha amarrado o acesso de quem pediu a exportação na minha própria branch, a dos [relatórios agendados](/pt/projects/reports-read-model), que reaproveitava o mesmo código de relatório, e o autor apertou isso duas semanas depois. Então o pipeline deixou passar um buraco, e eu tinha fechado na mão.

## Quem decide o que vai para o MR ainda sou eu

O pipeline escreve o review e oferece postar cada achado como comentário inline, com o rótulo de Conventional Comments que ele já carrega (issue, suggestion, nitpick e o resto), mais um bloco de suggestion que o autor aplica com um clique quando a correção é pequena. Quem escolhe o que sai sou eu. Em outro merge request desse primeiro lote, o pipeline analisou uma rota sobre templates compartilhados sem autorização, concluiu que era seguro porque esses templates são globais e deixou como question com 70. Postei como issue bloqueante mesmo assim, porque segurança vem primeiro e toda rota deveria checar acesso do mesmo jeito.

Desde novembro eu comento só blockers e issues, e uma tarefa sem nenhum dos dois é aprovada e vai para QA. Os re-reviews ganharam uma spec própria também: a segunda rodada aponta só o que os commits novos introduziram ou deixaram sem corrigir, e checa cada afirmação da resposta do autor. Numa mudança no resolver DNS em agosto, a primeira rodada achou que uma falha passageira no banco virava um bypass de filtragem cacheado para todos os clientes de um perfil. A segunda rodada viu os dois blockers corrigidos e o mesmo bug ainda aberto uma query antes: a correção fechou a porta por onde o bug entrou e deixou aberta a do lado.

## Duas decisões que eu revi

Em junho configurei o pipeline para pular merge requests com conflito, já que aquele código ia mudar de qualquer jeito. Em agosto um colega defendeu que a gente revisasse esses também, e eu pedi para o agente me ajudar a juntar os argumentos de por que isso estava errado. Em setembro voltei atrás: todos os reviews pendentes, com conflito ou não, um de cada vez no pipeline completo. Essa o colega ganhou.

A outra foi contra a minha própria documentação. Minhas pastas de feature têm RFCs e PRDs que dariam um ótimo embasamento, só que isso é o meu fluxo local, e os colegas não leem nem mantêm esses arquivos. Um colega rodando o pipeline num checkout limpo ia receber um review diferente do meu, então tirei. Ele lê só o que todo mundo compartilha: o diff e o código-fonte, a issue do Jira, as regras versionadas do CLAUDE.md e o histórico do git. A única peça pessoal, uma lista de falsos positivos que todo agente ignora, fica numa pasta no gitignore, e sendo sincero só usei em um repo até agora.

## Como trabalhei com o agente

Eu escrevi os requisitos e tomei as decisões. O agente auditou a v3, rascunhou a v4 e as specs, e escreve cada review, e eu leio todo relatório antes de qualquer coisa chegar a um colega. Onde passei por cima dele está neste texto: minha documentação fora do embasamento, o achado "seguro" postado como bloqueante, os 14 achados que ficaram no meu relatório.

## Onde ele ainda falha

O review nunca compila nem roda o código. O pipeline assume que a CI roda os linters e os testes, e os repos que eu reviso não têm pipeline de CI nenhum, então nada compila o código antes de um humano. Profundidade também custa token: em novembro pedi um review rápido porque meus tokens estavam acabando. E os mais de 130 reviews incluem re-reviews e relatórios antigos, de antes da v4.

## O que eu levo para o próximo

- Pontuar "é real?" separado de "importa?". Com um corte único, os 22 sobreviventes abaixo de 80 teriam sido cortados.
- Definir cada corte pelo custo de errar: 50 para um blocker, 85 para um nitpick.
- Postar menos do que o pipeline encontra. Um comentário numa mudança de 254 arquivos foi corrigido em uma semana.
- Embasar o review só no que o time inteiro compartilha, para o checkout limpo de um colega receber o mesmo review que eu recebo.
