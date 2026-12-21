A Vituax, a cloud white-label da Starti, ganhou uma API REST pública e um servidor MCP gerados de um único registro de rotas. As rotas do próprio painel entram uma a uma, então MSPs, os clientes deles e agentes de IA chamam 186 operações pelos mesmos handlers que o painel usa, no domínio do próprio MSP. Quatro tools MCP genéricas alcançam todas essas operações, em vez de 186 tools separadas. Mapear as rotas primeiro achou 14 defeitos, e os 13 que se confirmaram numa leitura mais atenta foram corrigidos antes de qualquer rota ficar pública. Tudo saiu 16 dias depois da primeira pergunta de design.

Cada MSP da Vituax atende as próprias empresas clientes no próprio domínio, com a própria marca, e até novembro de 2026 o único jeito de entrar na plataforma era o painel. O MSP que queria criar VMs pelas ferramentas dele, ou puxar faturas para o próprio financeiro, tinha uma única forma de automatizar isso: entregar o login de uma pessoa para um script. Agente de IA não tinha como entrar.

Está em produção com MSPs, e o time comercial fechou negócios por causa disso. Assumi a feature de ponta a ponta: o design, a API, o servidor MCP, o OAuth, o roteamento na borda e as telas de configuração no painel. A parte difícil era tudo que uma porta nova multiplica. Um defeito que uma pessoa encontra uma vez, um script encontra na velocidade da máquina, e um agente de IA lê texto escrito pelo cliente, então esse texto pode guiar o agente.

## Pedi o mapa antes do design

Comecei a sessão de design a partir de um brief curto: uma superfície pública, um servidor MCP que se comporta exatamente como a API, e limites decentes para qualquer MSP ou cliente de MSP. Uma pergunta depois, parei tudo e pedi primeiro um mapa de todas as rotas. Um parser separou as 366 rotas pelo guard de cada uma, e agentes leitores passaram pelas 221 que um tenant alcança, lendo o service de cada handler para classificar a rota como pública, pública mas sensível, só da interface ou não pública.

```chart O mapa reduziu 366 rotas a 159 que valia expor; rotas divididas e operações feitas sob medida viraram 186
title: Das rotas às operações expostas
Todas as rotas | 366
Um tenant alcança | 221 | c1
Vale expor | 159 | c5
Operações expostas | 186 | accent
```

Foi no mapa que apareceram as coisas assustadoras. Ele achou 14 defeitos que, com a API pública, virariam comportamento permanente, alguns do tipo em que o ID certo te entrega os dados de outro tenant. Um deles, numa leitura mais cuidadosa, era inofensivo e saiu da lista. Os outros 13 foram a primeira onda do build, antes de qualquer rota ficar pública, e como o painel chama as mesmas rotas, o painel ganhou as correções junto.

Dois precisaram de redesign, porque páginas sem login dependiam deles: os links de pagamento que a gente manda por e-mail para os clientes e os logos da tela de login. Assinar os links quebraria todo link sem assinatura que já estava na caixa de entrada de alguém no dia do release. O corte entre os dois é uma data, e eu não queria um bloqueio de deploy esperando alguém configurar ela, então o padrão ficou 1º de dezembro, o fim do mês em que o release saiu. Uma fatura em aberto emitida antes disso ainda abre pelo link antigo sem assinatura.

## Um registro de rotas: as rotas do painel são a API

A primeira recomendação na mesa era um contrato público separado sobre os mesmos services. Comparei três formatos:

| Opção                                                     | O que custaria                                                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| A API atual atrás de chaves, com uma allowlist central    | A mais rápida, e todo defeito e todo payload com formato de tela viram contrato público permanente              |
| Um contrato público separado sobre os mesmos services     | O melhor isolamento contra mudanças de interface, mais um segundo contrato para manter em sincronia para sempre |
| As rotas atuais liberadas uma a uma, com um opt-in tipado | Um handler e uma validação para o painel, o REST e o MCP                                                        |

Fiquei com a terceira. Por que não o contrato separado, que é o mais limpo? Porque dois contratos se distanciam, e os testes de paridade que deveriam manter os dois juntos só provam o que cobrem. Com o opt-in, cada rota exposta declara, do lado do handler, a permissão que precisa, o impacto, o custo no rate limit, como trata retry e o nome dela como operação MCP. Então expor alguma coisa é revisado no mesmo diff do código exposto, e o documento OpenAPI e o catálogo MCP saem do mesmo registro.

O opt-in acrescenta checagens e restringe. Ele prende a requisição ao escopo da credencial e tira o nome da plataforma das respostas para máquina, para o white label valer ali também, e nunca muda o que uma operação faz. Um job no CI compara o contrato público a cada mudança e só reporta. Minha primeira escolha era não ter trava nenhuma, e aceitei o relatório depois de uma rodada de contestação.

```diagram wide O painel, um script e um agente terminam no mesmo handler; as chamadas de máquina passam por quatro checagens no caminho
<svg viewBox="0 0 720 360">
  <title>Um handler por trás do painel, do REST e do MCP</title>
  <edge d="M178 58 H613 V116" class="c1" packet="2.2"/>
  <edge d="M178 155 H214" class="c3" packet="1.6" delay="0.4"/>
  <edge d="M178 263 H214" class="c2" packet="1.6" delay="0.9"/>
  <edge d="M488 228 C504 228 498 168 510 168" class="accent" packet="1.4" delay="1.2"/>
  <edge d="M613 216 V246" class="accent"/>
  <node x="8" y="30" w="170" h="56" icon="user" label="Painel" sub="uma pessoa logada" class="c1"/>
  <node x="8" y="127" w="170" h="56" icon="terminal" label="Script" sub="chave de API" class="c3"/>
  <node x="8" y="235" w="170" h="56" icon="robot" label="Agente de IA" sub="MCP, OAuth ou chave" class="c2"/>
  <group x="218" y="110" w="270" h="236" label="Checagens de máquina" icon="shield" class="c5"/>
  <node x="234" y="134" w="238" h="42" icon="key" label="Host e credencial" class="c5"/>
  <node x="234" y="188" w="238" h="42" icon="plug" label="Acesso liberado" class="c5"/>
  <node x="234" y="242" w="238" h="42" icon="lock" label="Escopo e permissão" class="c5"/>
  <node x="234" y="296" w="238" h="42" icon="timer" label="Custo e idempotência" class="c5"/>
  <step n="1" x="234" y="134" class="c5"/>
  <step n="2" x="234" y="188" class="c5"/>
  <step n="3" x="234" y="242" class="c5"/>
  <step n="4" x="234" y="296" class="c5"/>
  <node x="514" y="120" w="198" h="96" icon="code" label="Mesmo handler" sub="painel, REST e MCP" class="accent"/>
  <node x="514" y="250" w="198" h="56" icon="eye" label="Resposta auditada" sub="só a marca do MSP" class="accent"/>
</svg>
```

## Quatro tools MCP genéricas em vez de 186

Uma tool MCP por operação colocaria mais de 180 tools no contexto do agente antes dele fazer qualquer coisa. Fui de quatro tools genéricas, a mesma ideia que a Stripe e a Cloudflare usam nos servidores MCP delas: `search_operations`, `describe_operation`, `call_operation` e `get_operation`. A busca e a descrição só devolvem o que a credencial pode chamar, a chamada valida a entrada e despacha dentro do processo para a mesma rota que o painel usa, e a última acompanha tarefas longas, como criar uma VM. O custo de contexto fica estável, não importa quantas rotas a gente exponha depois.

```diagram wide O agente acha, lê e chama qualquer operação com quatro tools, então o contexto dele não cresce junto com a API
<svg viewBox="0 0 720 210">
  <title>As quatro tools MCP em ordem</title>
  <edge d="M112 90 H136" class="c2" packet="1.8"/>
  <edge d="M262 90 H286" class="c2" packet="1.8" delay="0.4"/>
  <edge d="M412 90 H436" class="c2" packet="1.8" delay="0.8"/>
  <edge d="M562 90 H586" class="accent" packet="1.8" delay="1.2"/>
  <node x="8" y="40" w="104" h="100" icon="robot" label="Agente de IA" sub="um escopo" class="c2"/>
  <node x="140" y="40" w="122" h="100" icon="search" label="Buscar" sub="search_operations" class="c1"/>
  <node x="290" y="40" w="122" h="100" icon="doc" label="Descrever" sub="describe_operation" class="c1"/>
  <node x="440" y="40" w="122" h="100" icon="send" label="Chamar" sub="call_operation" class="accent"/>
  <node x="590" y="40" w="122" h="100" icon="refresh" label="Acompanhar" sub="get_operation" class="c5"/>
  <step n="1" x="154" y="40" class="c1"/>
  <step n="2" x="304" y="40" class="c1"/>
  <step n="3" x="454" y="40"/>
  <step n="4" x="604" y="40" class="c5"/>
  <text x="201" y="164" class="sm mid muted">só o que pode chamar</text>
  <text x="351" y="164" class="sm mid muted">schema, impacto antes</text>
  <text x="501" y="164" class="sm mid muted">mesma rota do painel</text>
  <text x="651" y="164" class="sm mid muted">tarefas longas</text>
  <text x="360" y="198" class="sm mid muted">Quatro tools no contexto, não importa quantas operações existam.</text>
</svg>
```

O custo que eu aceitei: com uma tool só para chamar, o prompt de permissão do cliente de agente não consegue mais diferenciar "listar VMs" de "apagar VM". Por isso a descrição de toda operação começa pelo impacto dela.

## Chave para script, OAuth para agente

Os clientes de agente hospedados usam OAuth 2.1, porque é assim que eles se conectam a servidores MCP remotos. Script e CI usam chave de API, já que só com OAuth todo cron teria que passar por uma troca de token. A chave pertence ao tenant, então a integração continua funcionando quando a pessoa que criou sai da empresa. O token OAuth age por uma pessoa e nunca passa do papel atual dela.

Os dois respondem em todo host de tenant. Login, consentimento e documentação levam a marca do MSP e nunca a nossa, porque um host único da plataforma mostraria o nosso nome para todo cliente de um MSP white-label.

## O perigo era o alcance

A pergunta mais difícil foi prompt injection. Minha primeira resposta foi uma etapa de aprovação humana, em que uma ação sensível de um agente espera uma pessoa aprovar. Aí eu pedi mais uma rodada de casos de borda, e ela achou que criar uma regra de firewall estava classificado como público comum. A aprovação nunca teria impedido um agente de abrir o firewall.

Isso mudou a pergunta. Uma credencial do MSP alcança todas as empresas clientes, então o texto escrito por um cliente podia levar o agente aos recursos de outro cliente. Tirando esse alcance, o pior que o texto de um cliente consegue fazer é mexer nas coisas desse mesmo cliente. Então todo caminho de agente fica preso a exatamente um escopo, os recursos do próprio MSP ou uma empresa cliente, escolhido no consentimento ou na criação da chave e aplicado em toda chamada, listas e buscas incluídas. Chave REST também nasce com um escopo só. Uma chave para vários clientes é uma escolha só de admin, que precisa ser confirmada, e o endpoint MCP recusa esse tipo de chave. O preço é uma conexão por cliente, então um agente que trabalha para 30 clientes precisa de 30 conexões.

```diagram wide Uma credencial para vários clientes deixa o texto de um cliente levar o agente a qualquer lugar; com um escopo só, o estrago fica dentro daquele cliente
<svg viewBox="0 0 720 296">
  <title>Vários clientes contra um escopo só</title>
  <edge d="M178 102 V120" class="warn dash"/>
  <edge d="M178 174 L72 210" class="bad" packet="1.8"/>
  <edge d="M178 174 L178 210" class="bad" packet="1.8" delay="0.6"/>
  <edge d="M178 174 L284 210" class="bad" packet="1.8" delay="1.2"/>
  <edge d="M542 102 V120" class="warn dash"/>
  <edge d="M542 174 L436 210" class="ok" packet="1.8"/>
  <group x="8" y="24" w="340" h="256" label="Vários clientes" icon="warning" class="bad"/>
  <node x="24" y="52" w="308" h="50" icon="doc" label="Texto escrito pelo cliente A" sub="lido pelo agente" class="warn"/>
  <node x="93" y="124" w="170" h="50" icon="robot" label="Agente de IA" sub="credencial do MSP" class="c2"/>
  <node x="24" y="214" w="96" h="50" label="Cliente A" class="bad"/>
  <node x="130" y="214" w="96" h="50" label="Cliente B" class="bad"/>
  <node x="236" y="214" w="96" h="50" label="Cliente C" class="bad"/>
  <group x="372" y="24" w="340" h="256" label="Um escopo só" icon="shield" class="ok"/>
  <node x="388" y="52" w="308" h="50" icon="doc" label="Texto escrito pelo cliente A" sub="lido pelo agente" class="warn"/>
  <node x="457" y="124" w="170" h="50" icon="robot" label="Agente de IA" sub="só o cliente A" class="c2"/>
  <node x="388" y="214" w="96" h="50" label="Cliente A" class="ok"/>
  <node x="494" y="214" w="96" h="50" label="Cliente B" class="muted"/>
  <node x="600" y="214" w="96" h="50" label="Cliente C" class="muted"/>
</svg>
```

A aprovação sobreviveu à virada como uma segunda barreira, e eu construí ela. Dois dias depois, revisando a tela de consentimento, me perguntei o que "ações sensíveis" significava para quem lia aquela tela, e não consegui dar uma resposta limpa. Então tirei o nível e o fluxo de aprovação inteiro antes do release. As permissões viraram leitura e escrita, toda operação declara tags de impacto (destrutiva, gera custo, segredos, acesso), os resultados das tools embrulham o texto escrito pelo cliente como dado não confiável, e revelar senha de VM ou abrir console continuam totalmente fora da superfície de máquina.

## O que as revisões pegaram

O pior bug apareceu durante o build. Os services por baixo ignoravam o escopo da credencial, e um filtro vazio significava sem filtro, então uma chave com escopo de um cliente listaria as linhas de todos os clientes. Agora o pipeline reescreve o filtro vazio para o escopo da própria credencial antes do handler rodar, com teste para cada tipo de credencial.

A minha revisão das telas pegou mais dois. A documentação da API abria sem login, então levei ela para dentro do painel, atrás do login, e troquei a página de referência que a gente tinha construído por um Scalar embutido. Depois percebi que todo endpoint nessa referência estava com o corpo da resposta vazio, porque a extração de tipos do framework não devolvia nada na nossa versão do TypeScript, então os schemas de resposta agora saem de um arquivo gerado.

Depois disso eu pulei a última etapa do meu próprio fluxo, uma auditoria adversarial, e o code review de um colega achou 13 problemas. Duas operações de VM que eu tinha exposto só reescreviam o registro no banco e nunca chegavam ao hypervisor, então removi as duas. Uma chave restrita com permissão de gerenciar chaves conseguia rotacionar uma chave mais forte, então decidi que chave nunca gerencia chave. O endpoint MCP só falava a versão mais nova da spec, o que deixava de fora a maioria dos clientes de agente, e sem refresh token o agente precisava de um novo consentimento a cada hora, então o refresh token agora dura sete dias. Os 13 foram corrigidos antes do release.

## Como eu trabalhei com os agentes

Construí isso com o [EF Harness](/pt/projects/ef-harness), o fluxo que eu uso com agentes de código. Um agente me entrevistou sobre o design uma pergunta por vez, scouts só de leitura conferiram a documentação contra o código, e agentes construtores escreveram as fatias a partir de um contrato que eu aprovei. Eu tomei as decisões e revisei todas as telas, e foi nessa revisão que a documentação pública, a página de referência e o fluxo de aprovação mudaram.

## Onde está hoje

Saiu no release de 25 de novembro com a [API nova](/pt/projects/legacy-api-rewrite) em que ela foi construída, ao lado da API antiga, que continua rodando até ser desligada. Está em produção com MSPs, e o time comercial fechou negócios por causa disso. Algumas coisas continuam em aberto:

- Os valores de rate limit por plano ficaram com o comercial, então todo plano roda um perfil provisório, com um mais restrito para contas de teste.
- Não existe sandbox, então os testes acontecem em contas de teste, e o uso da API ainda não é cobrado.
- O diff no CI reporta mudanças que quebram contrato, mas não bloqueia.
- Prompt injection dentro de um mesmo cliente é um risco aceito, coberto pelo escopo único, pelas tags de impacto e pela marcação de texto não confiável.

## O que eu levaria para a próxima API

- Mapeie as rotas antes de desenhar a superfície. O mapa achou 14 defeitos antes de qualquer script de cliente.
- Pergunte o que uma credencial alcança antes de perguntar o que ela pode fazer. Cortar o alcance cobriu o caso do firewall que a aprovação deixava passar.
- Coloque o opt-in na própria rota, para que expor alguma coisa seja revisado no mesmo diff do código.
- Rode a etapa adversarial mesmo com todos os gates verdes. A branch estava verde quando um colega achou 13 problemas nela.
