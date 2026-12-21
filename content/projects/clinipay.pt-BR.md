O CliniPay é um sistema de pré-aprovação que eu construí sozinho com um agente de código: a clínica preenche o cadastro do paciente uma vez, quatro financeiras simuladas são consultadas em paralelo, e cada resposta aparece na tela assim que chega, então em até 10 segundos o paciente compara as ofertas pela menor parcela ou pelo menor custo total. As filas rodam dentro do Postgres com pg-boss, então uma transação só cria a consulta e todos os jobs de que ela precisa, e o prazo de 10 segundos também é um job, que sobrevive a um restart. São 274 testes unitários e de integração, 93 deles contra um Postgres real, e 81 testes E2E no navegador.

Um paciente na recepção da clínica quer financiar um tratamento, e quatro financeiras poderiam aprovar. O CliniPay pergunta para todas ao mesmo tempo, e por trás um backoffice de operação acompanha a saúde de cada financeira e consegue desligar uma delas.

Da primeira pergunta de design até o CI, tomei as decisões de produto e de arquitetura, revisei o que o agente escreveu, testei o produto na mão e devolvi até ficar certo. Foram cerca de 33 horas no relógio, do primeiro prompt ao build pronto, contando uma noite de sono e dois reinícios do PC. As financeiras são simuladas atrás de um adapter, e eu falo mais disso no final.

## A Duna não cabe em dez segundos

As regras cabem numa frase: quatro financeiras, cada uma com a própria velocidade e a própria regra de aprovação, e um orçamento de 10 segundos para a consulta inteira. A Aurora responde entre meio segundo e um segundo e meio, a Cedro entre um e três segundos, a Boreal entre dois e cinco. A Duna leva de 4 a 15 segundos e falha com HTTP 500 três vezes em cada dez, então boa parte das vezes ela não chega a tempo de jeito nenhum.

```diagram wide Cada financeira responde na própria janela, e a da Duna passa da linha dos 10 segundos, então o prazo precisa cortar ela
<svg viewBox="0 0 720 300">
  <title>Janelas de resposta das quatro financeiras simuladas contra o prazo de 10 segundos</title>
  <line x1="160" y1="20" x2="160" y2="252" class="faint"/>
  <line x1="335" y1="20" x2="335" y2="252" class="faint"/>
  <line x1="510" y1="20" x2="510" y2="252" class="warn thick"/>
  <line x1="685" y1="20" x2="685" y2="252" class="faint"/>
  <node x="8" y="24" w="140" h="50" icon="company" label="Aurora" class="c1"/>
  <node x="8" y="82" w="140" h="50" icon="company" label="Cedro" class="c5"/>
  <node x="8" y="140" w="140" h="50" icon="company" label="Boreal" class="c2"/>
  <node x="8" y="198" w="140" h="50" icon="company" label="Duna" class="c3"/>
  <rect x="177" y="35" width="35" height="28" rx="6" class="c1 fill"/>
  <rect x="195" y="93" width="70" height="28" rx="6" class="c5 fill"/>
  <rect x="230" y="151" width="105" height="28" rx="6" class="c2 fill"/>
  <rect x="300" y="209" width="210" height="28" rx="6" class="c3 fill"/>
  <rect x="510" y="209" width="175" height="28" rx="6" class="bad ghost"/>
  <text x="224" y="54" class="sm muted">0,5 a 1,5 s</text>
  <text x="277" y="112" class="sm muted">1 a 3 s</text>
  <text x="347" y="170" class="sm muted">2 a 5 s</text>
  <text x="312" y="228" class="sm">4 a 15 s, 30% de falha</text>
  <text x="598" y="228" class="sm mid bad">cortada</text>
  <text x="160" y="272" class="sm mid muted">0 s</text>
  <text x="335" y="272" class="sm mid muted">5 s</text>
  <text x="510" y="272" class="sm mid warn b">prazo de 10 s</text>
  <text x="685" y="272" class="sm mid muted">15 s</text>
</svg>
```

Disparar quatro chamadas HTTP leva poucas linhas de código, e o resto do projeto mora em volta delas. Uma financeira lenta não pode segurar as outras três. O prazo precisa sobreviver a um restart da API. Um clique duplo ou um retry de rede não pode criar uma segunda consulta, e recarregar a página tem que reconstruir a tela exatamente igual. E isso é dinheiro e dado pessoal, então o arredondamento tem que ser exato e o CPF do paciente nunca pode aparecer numa resposta pública ou numa URL.

## Filas no Postgres com pg-boss

Eu não queria um segundo datastore só para fila, então fui de pg-boss, que roda as filas dentro do Postgres. A minha anotação na época era basicamente um link para o [youjustneedpostgres.com](https://youjustneedpostgres.com/).

Com a fila no Postgres, os jobs nascem na mesma transação da consulta. Quando a clínica envia, uma transação cria a consulta com o prazo dela, quatro tentativas marcadas como pendentes, um job por financeira, cada um na própria fila, e um job finalizador que só começa no prazo. Aí ela faz o commit e a API responde `202` com o id. Uma consulta não existe sem os jobs dela, nem o contrário. O custo é mais carga no banco e um processo de worker separado, o que é tranquilo nesse volume.

```diagram wide Uma transação cria a consulta e todos os jobs de que ela vai precisar, então um não existe sem o outro
<svg viewBox="0 0 720 320">
  <title>A consulta, os jobs das financeiras e o finalizador, nascendo numa transação só</title>
  <edge d="M140 120 H186" class="c1" packet="1.6"/>
  <edge d="M190 270 H74 V162" class="ok" label="202 + id" lx="130" ly="270"/>
  <edge d="M440 144 C462 144 462 96 480 96" class="c3" packet="1.6" delay="0.6"/>
  <edge d="M440 212 C462 212 462 214 480 214" class="dash"/>
  <node x="8" y="96" w="132" h="64" icon="browser" label="Formulário" sub="POST + chave" class="c1"/>
  <group x="190" y="24" w="250" h="272" label="Uma transação" icon="database" class="accent"/>
  <node x="206" y="48" w="218" h="56" icon="doc" label="Consulta" sub="prazo: agora + 10 s" class="c2"/>
  <node x="206" y="116" w="218" h="56" icon="list" label="4 jobs de financeira" sub="uma fila por financeira" class="c3"/>
  <node x="206" y="184" w="218" h="56" icon="timer" label="Job finalizador" sub="começa no prazo" class="warn"/>
  <node x="482" y="64" w="230" h="64" icon="server" label="Workers" sub="com o tempo que resta" class="c3"/>
  <node x="482" y="182" w="230" h="64" icon="clock" label="Finalizador" sub="pendente vira indisponível" class="warn"/>
  <step n="1" x="22" y="96" class="c1"/>
  <step n="2" x="204" y="24"/>
  <step n="3" x="496" y="64" class="c3"/>
  <step n="4" x="496" y="182" class="warn"/>
</svg>
```

## O prazo também é um job

Um `setTimeout` na API morre junto com o processo. Então o prazo é o job finalizador, agendado para a criação mais 10 segundos, e ele sobrevive a um restart. Cada worker chama a financeira com um abort signal ajustado para o tempo que resta, e quando o finalizador roda, toda tentativa ainda pendente vira indisponível e a consulta fecha. As leituras também finalizam uma consulta que passou do prazo, então uma fila travada não deixa a tela girando.

A disputa entre o finalizador e um worker atrasado é o tipo de bug que vai para produção sem ninguém ver, então o update do worker só vale enquanto a tentativa ainda está pendente, e um teste de integração num Postgres real fixa esse caso. A carga em paralelo achou outro bug: travar a linha da consulta com `FOR UPDATE` dava deadlock contra os inserts de oferta, e `FOR NO KEY UPDATE` resolveu. Na stack local, uma consulta em que as quatro financeiras aprovaram fechou em 5,2 segundos, então o prazo só importa quando uma financeira fica muda.

## Sem retry, e um circuit breaker que eu calculei errado

Por que não tem retry dentro dos 10 segundos? Porque um retry gasta o orçamento do fluxo inteiro numa financeira só, e uma pré-aprovação repetida é uma segunda consulta de crédito, que pode aparecer duas vezes no nome do paciente. Uma falha pontual aparece como "indisponível", e eu aceitei isso.

Para uma financeira que continua falhando existe um circuit breaker: se 16 das últimas 20 tentativas falharam, ele abre por 30 segundos e depois deixa passar uma tentativa de teste. Eu também queria uma pessoa no circuito, então o backoffice tem um liga/desliga por financeira ao lado do breaker automático.

A estimativa do design dizia que o breaker quase nunca ia abrir na Duna por acidente, uma vez a cada 180 mil janelas. Ela só contava os 500. Uma rodada de revisão percebeu que timeout também é falha: com a Duna respondendo de forma uniforme entre 4 e 15 segundos, quase metade das respostas que não são 500 passa do prazo, então a taxa de falha dela fica em torno de 62%, e uma janela normal abre o breaker em cerca de 7% das vezes.

```diagram wide A estimativa só contava os 500; contando os timeouts, o tráfego normal abre o breaker da Duna em cerca de 7% das janelas
<svg viewBox="0 0 720 220">
  <title>As chances do breaker da Duna, antes e depois de contar os timeouts</title>
  <text x="8" y="22" class="caps muted">Estimativa do design</text>
  <text x="8" y="122" class="caps bad">Depois da revisão</text>
  <edge d="M228 66 H254" class="faint"/>
  <edge d="M466 66 H492" class="faint"/>
  <edge d="M228 166 H254" class="bad" packet="1.8"/>
  <edge d="M466 166 H492" class="bad" packet="1.8" delay="0.9"/>
  <node x="8" y="36" w="220" h="60" icon="warning" label="Só os HTTP 500" sub="taxa de falha de 30%" class="muted"/>
  <node x="258" y="36" w="208" h="60" icon="shield" label="16 de 20 falham" sub="breaker abre por 30 s" class="muted"/>
  <node x="496" y="36" w="216" h="60" icon="chart" label="1 em 180 mil" sub="janelas abrem o breaker" class="muted"/>
  <node x="8" y="136" w="220" h="60" icon="timer" label="500 e timeouts" sub="taxa de falha perto de 62%" class="c3"/>
  <node x="258" y="136" w="208" h="60" icon="shield" label="16 de 20 falham" sub="mesma regra" class="c3"/>
  <node x="496" y="136" w="216" h="60" icon="chart" label="7% das janelas" sub="abrem com tráfego normal" class="bad"/>
</svg>
```

Esse ponto continua aberto: o limite precisa mudar. O breaker também me custou uma reversão. O simulador consegue forçar resultados para demo e teste, como "a Duna falha" ou "ninguém aprova", e a minha primeira correção fazia as tentativas forçadas respeitarem o breaker. A suíte E2E então quebrou 10 testes, porque o breaker da Duna tinha aberto com o tráfego normal, e hoje os cenários forçados pulam o breaker.

## Um segundo clique, um reload, um stream travado

Todo envio leva um `Idempotency-Key`, então um clique duplo ou um retry de rede devolve a primeira resposta. Cada paciente tem limite de 5 consultas em 24 horas. Duas abas abertas ainda geram duas consultas; deduplicar estava na mesa e eu deixei de fora.

Para o status ao vivo eu fui de Server-Sent Events: o dado só vai do servidor para o navegador, é HTTP comum e reconecta sozinho, enquanto um WebSocket acrescenta um canal de volta que ninguém usa. Toda conexão começa escutando as mudanças antes de ler e mandar o snapshot completo, porque na ordem contrária uma financeira que respondesse entre a leitura e a inscrição ficaria de fora. O `LISTEN/NOTIFY` do Postgres só avisa "leia de novo", e uma releitura a cada 2 segundos cobre uma notificação perdida.

```diagram wide Notificação é só um aviso para reler; toda conexão começa com o quadro inteiro, e o polling assume quando o stream trava
<svg viewBox="0 0 720 340">
  <title>Status ao vivo: escuta primeiro, depois o snapshot, notify como aviso, polling como fallback</title>
  <edge d="M158 62 H192" class="c3" packet="1.6"/>
  <edge d="M342 62 H376" class="c2" packet="1.6" delay="0.4"/>
  <edge d="M536 62 H570" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M456 136 V98" class="c2 dash"/>
  <edge d="M530 276 H640 V98" class="warn" packet="2" label="GET a cada 2 s" lx="640" ly="190"/>
  <node x="8" y="30" w="150" h="64" icon="server" label="Worker" sub="salva + NOTIFY" class="c3"/>
  <node x="196" y="30" w="146" h="64" icon="database" label="Postgres" sub="LISTEN" class="c2"/>
  <node x="380" y="30" w="156" h="64" icon="process" label="API" sub="escuta primeiro" class="c2"/>
  <node x="574" y="30" w="138" h="64" icon="browser" label="Tela" sub="via SSE" class="accent"/>
  <node x="380" y="136" w="156" h="56" icon="refresh" label="Releitura" sub="a cada 2 s" class="c2"/>
  <group x="8" y="226" w="522" h="100" label="Polling quando o stream trava" icon="warning" class="warn"/>
  <node x="24" y="252" w="156" h="56" icon="cross" label="2 falhas" sub="seguidas" class="warn"/>
  <node x="194" y="252" w="156" h="56" icon="timer" label="Sem snapshot" sub="em 3 s" class="warn"/>
  <node x="364" y="252" w="156" h="56" icon="clock" label="Ainda aberta" sub="2 s após o prazo" class="warn"/>
</svg>
```

Sinceramente, o fallback é a parte de que eu menos me orgulho, porque o README descrevia ele antes de o client ter. Uma revisão final num clone limpo pegou isso, e eu adicionei com os testes escritos antes: quando o stream falha duas vezes seguidas ou trava atrás de um proxy, a página passa para polling, avisa que a conexão ao vivo está instável e descarta qualquer resposta mais antiga do que a que já está na tela.

## Dinheiro em centavos, CPF nunca em texto puro

Dinheiro fica em centavos inteiros, e a parcela usa a fórmula Price com arredondamento half-up em aritmética inteira exata, num único serviço de precificação que o worker só chama. O CPF é criptografado com AES-256-GCM, e a busca passa por um HMAC separado dele:

```sql
cpf_hmac        bytea    -- determinístico, para busca
cpf_ciphertext  bytea    -- AES-256-GCM
cpf_key_version smallint
```

A URL da consulta é um id aleatório sem nada pessoal nela. Agentes de revisão auditaram o build de forma adversarial, e as duas primeiras rodadas reprovaram por bons motivos: o payload público expunha a renda do paciente vezes dez como "valor máximo aprovável", o compose de produção publicava o Postgres em todas as interfaces com uma senha literal, e um CPF parcial chegava numa URL. Uma revisão posterior ainda pegou um setup de HTTPS local que expunha o servidor de dev no Wi-Fi.

## O que os testes verdes não viram

O primeiro build completo passou em todos os testes, e quando eu abri no navegador a UI estava meia-boca. O loop de testar na mão, avaliar e mandar o feedback tomou o resto daquele dia, e foi a parte mais demorada do projeto. O campo de telefone aceitava `00000000000`, o Enter não fazia nada no formulário, um reload no passo 2 deixava o passo 1 vazio, a máscara de dinheiro não aplicava enquanto a pessoa digitava, e os dropdowns do calendário fechavam sozinhos. Eu ainda reverti uma resposta minha do design ali: eu tinha dito que um reload começa com o formulário vazio, e hoje o cadastro guarda um rascunho por aba por 30 minutos, nunca com o idempotency key.

Rodei o build inteiro pelo [EF Harness](/pt/projects/ef-harness), o meu plugin para desenvolvimento guiado por spec com agentes. O agente me entrevistou sobre o design, eu tomei as decisões, ele escreveu, e eu revisei e devolvi. Algumas recomendações dele eu aceitei, como os jobs na mesma transação, o sem retry e o stream que escuta antes de mandar o snapshot. Outras eu derrubei: TypeBox em tudo em vez de zod, o liga/desliga manual ao lado do breaker, e paginação por offset em vez de keyset, porque nesse volume o keyset resolvia um problema que ninguém tinha.

## Onde está hoje

São 274 testes unitários e de integração, 93 deles contra um Postgres real e sem factories (uma regra de lint obriga os testes a criar dados só pelo código da própria aplicação), mais 81 testes E2E no navegador. O CI no GitHub Actions tem 4 checks obrigatórios e roda a suíte E2E contra a mesma stack que o `bun run up` sobe num notebook. A primeira execução do CI ficou vermelha em 3 dos 4 jobs, todos por detalhes de Linux e Docker que a minha máquina Windows escondia.

As financeiras são simuladas atrás de uma interface de adapter e chamadas por HTTP de verdade, então uma integração real troca o adapter. Não tem deploy público: o comando de deploy existe e nunca rodou contra um servidor. O limite do breaker da Duna continua sendo o ponto aberto lá de cima, e o backoffice tem um único operador cuja sessão não pode ser revogada antes de expirar.

## O que eu levo deste projeto

- Quando um job tem que existir exatamente quando uma linha existe, coloque a fila no mesmo banco da linha.
- Um prazo que importa mora no banco como job, porque um timer num processo morre junto com ele.
- Faça a conta de falha com todo jeito que uma chamada pode falhar. Timeout é falha, e sem ele a minha estimativa errou por quatro ordens de grandeza.
- Teste verde é onde o teste na mão começa. A parte mais longa deste build foi o loop no navegador.
