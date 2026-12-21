O Roda Belém é um mapa de acessibilidade para Belém, minha cidade, feito como projeto de equipe na UFPA em 2023, e só uma parte dele funciona. Você abre, ele te localiza e coloca um pin em cada lugar em volta, perguntando primeiro ao próprio banco e indo ao Google só quando ele conhece menos de 16 lugares em volta. Um cuckoo filter de 32 MiB lembra 10 milhões de IDs de lugares do Google, onde o Bloom filter que ele substituiu ocupava uns 114 MiB, dimensionado para 100 milhões. A parte que era o motivo do projeto, as pessoas marcando um lugar com 12 critérios de acessibilidade para os outros saberem se dá para entrar, nunca passou das telas.

Eu escrevi todo o código (uma API em Go, um app em SvelteKit com uma casca Android e uma landing page pequena), fiz a pesquisa e tomei as decisões de produto, e o pessoal da equipe montou a apresentação e foi conversar com as pessoas sobre o app. Então todo bug deste texto é meu, o que facilita na hora de escrever sobre eles.

## Estrela não diz nada sobre o banheiro

"Esse lugar é acessível?" não tem resposta de sim ou não. Um restaurante com rampa e sem banheiro adaptado serve para um café e não serve para um jantar, e o que um cadeirante precisa tem pouco a ver com o que uma pessoa surda precisa. Por isso, além da nota em estrelas de sempre, uma avaliação traz uma lista de critérios concretos, coisas que dá para conferir na porta. Comecei com uma lista de 15 e deixei 12 na tela:

|                           |                                      |                               |
| ------------------------- | ------------------------------------ | ----------------------------- |
| Rampa                     | Elevador                             | Banheiro adaptado             |
| Sinalização em Braille    | Piso tátil                           | Vaga reservada                |
| Mesas e balcões adaptados | Cadeira de rodas disponível no local | Libras                        |
| Cão-guia permitido        | Acessibilidade online                | Acesso a tecnologia assistiva |

Áreas de grande circulação, telefones adaptados e vídeo interfone foram os que eu comentei no código. Um cadeirante filtraria por rampa e uma pessoa surda por Libras, um critério de cada vez. Os chips desse filtro estão na tela, e nunca foram ligados a uma query.

## Primeiro o nosso banco, depois o Google

A descoberta de lugares próximos é o fluxo que funciona de ponta a ponta, e foi para lá que foi a maior parte da engenharia. Ao abrir, o app pega a sua localização (pelo Capacitor no celular, pela API do navegador no resto), centraliza o mapa e pede para a API os lugares em volta. Mexer no mapa não dispara nada. Você toca em "Procurar aqui", o app mede o mapa de um canto ao outro e manda isso como raio, que é a diagonal inteira, ou seja, umas duas vezes o que a tela precisa. Só vi isso relendo o código para escrever este texto.

A API pergunta primeiro ao MySQL, com uma query de distância. Se voltam 16 lugares ou mais, essa é a resposta e o Google nem é chamado. Com 15 ou menos, o app pergunta de novo com uma flag ligada, e a API chama a busca por proximidade do Google, salva os lugares que ainda não conhecia e devolve esses. O app desenha até 70, cada um com um pin SVG próprio e o ícone de categoria do Google dentro, então uma farmácia já parece farmácia antes de qualquer toque.

```diagram wide O app pergunta primeiro ao nosso banco e só chama o Google quando voltam menos de 16 lugares
<svg viewBox="0 0 720 336">
  <title>Descoberta de lugares próximos: banco primeiro, Google como fallback</title>
  <edge d="M158 84 H192" class="c1" packet="1.6"/>
  <edge d="M366 84 H400" class="ok" packet="1.6" delay="0.4"/>
  <edge d="M544 84 H578" class="ok" packet="1.6" delay="0.8"/>
  <edge d="M281 132 V196" class="warn"/>
  <edge d="M366 248 H400" class="c3" packet="1.8"/>
  <edge d="M544 248 H578" class="c3" packet="1.8" delay="0.6"/>
  <edge d="M647 200 V136" class="accent" packet="1.8" delay="1.2" label="lugares novos" lx="647" ly="172"/>
  <node x="8" y="36" w="150" h="96" icon="phone" label="App" sub="toca Procurar aqui" class="c1"/>
  <node x="196" y="36" w="170" h="96" icon="database" label="Nosso banco" sub="lugares dentro do raio" class="c5"/>
  <node x="404" y="36" w="140" h="96" icon="check" label="16 ou mais" sub="sem chamar o Google" class="ok"/>
  <node x="582" y="36" w="130" h="96" icon="pin" label="Mapa" sub="até 70 pins" class="c1"/>
  <node x="196" y="200" w="170" h="96" icon="refresh" label="15 ou menos" sub="o app pede de novo" class="warn"/>
  <node x="404" y="200" w="140" h="96" icon="globe" label="Google Places" sub="busca por perto" class="c3"/>
  <node x="582" y="200" w="130" h="96" icon="filter" label="Cuckoo filter" sub="salva só IDs novos" class="accent"/>
  <step n="1" x="22" y="36" class="c1"/>
  <step n="2" x="210" y="36" class="c5"/>
  <step n="3" x="210" y="200" class="warn"/>
  <step n="4" x="418" y="200" class="c3"/>
  <step n="5" x="596" y="200"/>
  <text x="360" y="326" class="sm mid muted">A próxima busca na mesma área para no passo 2.</text>
</svg>
```

Por que perguntar primeiro ao nosso banco? Porque cada chamada ao Google custa dinheiro e tempo, e uma cidade não muda tanto assim: as lojas em volta do Ver-o-Peso são as mesmas amanhã. Depois que uma busca preenche um bairro, a próxima ali é respondida só pelo MySQL.

## Um Bloom filter do tamanho do planeta

O Google devolve lugares que o banco já tem, e conferir cada um com uma query custa uma ida ao banco por resultado. Então o caso de uso de busca mantém em memória um filtro com todo ID de lugar do Google que já foi salvo. Ele responde "com certeza é novo" ou "provavelmente já vi", e só os novos são gravados.

A minha primeira versão, em maio, era um Bloom filter dimensionado para 100 milhões de IDs com 1% de falso positivo. Isso dá uns 114 MiB de memória para lembrar os lugares de uma cidade só, e Belém não tem 100 milhões de lugares, eu conferi. Em junho troquei por um cuckoo filter para 10 milhões de IDs, que ocupa 32 MiB. Eu queria isso pronto para produção e para milhares de usuários desde o primeiro dia, e o cuckoo filter era a opção mais barata e mais rápida que não pedia nada novo em volta. Uma consulta lê dois buckets pequenos, enquanto o Bloom filter conferia sete bits espalhados por 114 MiB. Com fingerprints de 16 bits ele também diz "já vi" por engano mais ou menos uma vez a cada 10 mil consultas, contra uma a cada 100, e aqui um "já vi" falso quer dizer que um lugar de verdade nunca é salvo.

```chart Dimensionar o filtro para uma cidade, e trocar a estrutura, levou de uns 114 MiB para 32
title: Memória do filtro de IDs de lugares
unit: MiB
Bloom filter, 100 milhões de IDs | 114 | bad
Cuckoo filter, 10 milhões de IDs | 32 | accent
```

A troca substituiu um arquivo da camada de infra e a linha do `main` que cria o filtro, e nada mais no fluxo mudou. Ela também matou um bug da minha versão com Bloom: o reload lia o arquivo salvo um byte por palavra de 64 bits, então depois de um restart o filtro não ia lembrar de nada útil. A biblioteca do cuckoo já traz encode e decode prontos.

Essa parte ainda tem buracos. O filtro só é salvo em disco quando alguém chama um endpoint aberto, nada salva no shutdown, e a coluna do ID do lugar não tem unique constraint, então um restart sem salvar duplicaria lugares sem reclamar.

## Minha query achatou Belém de norte a sul

A query de distância tem um erro que eu tenho um certo orgulho de ter achado e nenhum de ter escrito. O MySQL lê `POINT(x, y)` como longitude e depois latitude, e eu escrevi a latitude primeiro, tanto para os lugares salvos quanto para o centro da busca:

```sql
-- o que eu escrevi
WHERE ST_DISTANCE_SPHERE(POINT(lat, lng), POINT(?, ?)) <= ?
-- o que o MySQL espera
WHERE ST_DISTANCE_SPHERE(POINT(lng, lat), POINT(?, ?)) <= ?
```

Em Belém a query roda, porque a nossa longitude, -48,5, também é uma latitude válida, e mede errado. Uma distância norte-sul é tratada como uma leste-oeste na latitude 48, então um lugar 1 km ao norte aparece a 663 m e o círculo de busca vira uma elipse cerca de 1,5 vez mais alta do que larga. Em qualquer lugar com longitude acima de 90°, como quase toda a Ásia, a query falha de vez.

```diagram Com a latitude no lugar da longitude, as distâncias norte-sul encolhem um terço e a busca vai até 1,5 km ao norte
<svg viewBox="0 0 720 312">
  <title>O círculo de busca que eu queria e a elipse que o MySQL mediu</title>
  <text x="180" y="22" class="caps muted mid">O que eu queria</text>
  <text x="180" y="42" class="sm mono mid">POINT(lng, lat)</text>
  <circle cx="180" cy="180" r="80" class="c1 fill"/>
  <line x1="180" y1="180" x2="260" y2="180" class="c1 dash"/>
  <line x1="180" y1="180" x2="180" y2="100" class="c1 dash"/>
  <text x="222" y="196" class="sm mid">1 km</text>
  <text x="188" y="142" class="sm">1 km</text>
  <icon name="pin" x="168" y="156" class="c1"/>
  <text x="540" y="22" class="caps bad mid">O que o MySQL mediu</text>
  <text x="540" y="42" class="sm mono mid">POINT(lat, lng)</text>
  <ellipse cx="540" cy="180" rx="80" ry="121" class="bad fill"/>
  <circle cx="540" cy="180" r="80" class="muted ghost"/>
  <line x1="540" y1="180" x2="620" y2="180" class="bad dash"/>
  <text x="628" y="184" class="sm">1 km a leste</text>
  <line x1="510" y1="59" x2="534" y2="59" class="bad"/>
  <text x="504" y="63" class="sm end">chega a 1,5 km ao norte</text>
  <line x1="546" y1="100" x2="608" y2="100" class="warn dash"/>
  <circle cx="540" cy="100" r="5" class="warn solid"/>
  <text x="614" y="96" class="sm b">1 km ao norte</text>
  <text x="614" y="112" class="sm b">vira 663 m</text>
  <icon name="pin" x="528" y="156" class="bad"/>
</svg>
```

## As avaliações quebram em três pontos

O filtro de acessibilidade na API é a outra metade do produto, e do jeito que está ele não funciona. Em junho guardei os critérios numa tabela própria, uma linha por avaliação e critério. Dezessete dias depois troquei por uma coluna de texto separada por vírgula na avaliação, buscada com o `FIND_IN_SET` do MySQL, para não precisar de join. Esse trade-off abre mão de índice, porque o `FIND_IN_SET` não usa nenhum, e nesse tamanho eu aceitei.

Aí três erros pequenos se empilharam em cima disso. A query lê `accessibilityFeatures`, e a coluna se chama `accessibility_features`. O insert monta uma string nullable sem marcar como válida, então toda avaliação nova grava NULL. E o endpoint que adiciona um critério concatena com `CONCAT`, e `CONCAT` com NULL continua NULL. Eu escolhi o sqlc em vez de um ORM para as queries serem SQL puro compilado em Go tipado, e ele gerou uma função tipada em volta do nome de coluna errado sem dar um pio. Não tem teste em nenhum dos dois repositórios, e foi assim que os três passaram.

## Um código, dois builds que não se entendiam

Eu queria um código SvelteKit só para o navegador e para o Android via Capacitor, e em 2023 isso era mais difícil do que parece. O build web queria renderização no servidor, para a chave do Google Maps vir de uma variável do servidor na hora da requisição. O build Android queria um app estático e pré-renderizado, então por sete semanas eu compilei a chave no cliente para o mapa carregar no celular, e em julho devolvi ela para o servidor. O adapter do SvelteKit ficou indo e voltando entre auto, Vercel e Node até o último dia. Também troquei de kit de UI duas vezes, Konsta para Skeleton e depois Flowbite, essa última junto com o salto para o Svelte 4, uma semana depois do lançamento.

Na API, eu treinei ports and adapters num repositório de estudo pequeno antes, e depois usei de verdade: o domínio declara os gateways e os repositórios MySQL implementam. O caso de uso de busca ainda recebe o client do Google e o cuckoo filter como tipos concretos, o que estava ok para um projeto de três meses.

## O que funciona e o que é só tela

```diagram wide Um fluxo funciona do celular até o banco; o resto para na tela ou na API
<svg viewBox="0 0 720 368">
  <title>Fluxo que funciona, telas sem lógica e endpoints da API que o app nunca usa</title>
  <group x="8" y="24" w="340" h="228" label="Funciona de ponta a ponta" icon="check" class="ok"/>
  <node x="24" y="48" w="150" h="90" icon="web" label="Mapa" sub="Google Maps" class="ok"/>
  <node x="184" y="48" w="150" h="90" icon="pin" label="Pins próprios" sub="ícone de categoria" class="ok"/>
  <node x="24" y="148" w="150" h="90" icon="phone" label="Geolocalização" sub="Capacitor ou navegador" class="ok"/>
  <node x="184" y="148" w="150" h="90" icon="search" label="Lugares próximos" sub="banco primeiro" class="ok"/>
  <group x="372" y="24" w="340" h="228" label="Só tela" icon="warning" class="warn"/>
  <node x="384" y="48" w="156" h="56" icon="search" label="Busca" sub="texto ignorado" class="warn"/>
  <node x="548" y="48" w="156" h="56" icon="filter" label="Filtros" sub="sem ligação" class="warn"/>
  <node x="384" y="112" w="156" h="56" icon="bell" label="Favoritos" sub="cards falsos" class="warn"/>
  <node x="548" y="112" w="156" h="56" icon="user" label="Perfil" sub="página vazia" class="warn"/>
  <node x="384" y="176" w="156" h="56" icon="lock" label="Login" sub="não chama a API" class="warn"/>
  <node x="548" y="176" w="156" h="56" icon="edit" label="Avaliações" sub="mock estático" class="warn"/>
  <group x="8" y="276" w="704" h="84" label="Endpoints da API que o app nunca chama" icon="server" class="c2"/>
  <node x="24" y="298" w="216" h="50" icon="list" label="Avaliações" sub="filtro quebrado" class="c2"/>
  <node x="252" y="298" w="216" h="50" icon="users" label="Usuários, favoritos" sub="nunca chamados" class="c2"/>
  <node x="480" y="298" w="216" h="50" icon="key" label="Autenticação JWT" sub="header diferente" class="c2"/>
</svg>
```

O mapa, os pins, a geolocalização e a descoberta de lugares próximos funcionam. Busca, chips de filtro, favoritos, perfil e o formulário de avaliação são telas: o campo de busca está ligado a uma variável que ninguém lê, os favoritos mostram cards de exemplo e a página de perfil é um arquivo vazio. O formulário de login nunca chama a API, e a validação de e-mail ainda rejeita todo endereço de verdade. Se você nega a permissão de localização, o mapa abre no Rio de Janeiro, um padrão ousado para um app chamado Roda Belém.

A API tem endpoints de lugares, avaliações, usuários, favoritos e pontos com JWT, e eles precisariam de trabalho antes do app poder chamar. O app manda o token puro, o middleware espera `Bearer` na frente e quebra a string no espaço, então a primeira requisição autenticada teria dado panic. Apagar lugares e usuários ficou sem proteção, e o endpoint de pontos deixa qualquer usuário logado colocar qualquer valor nos pontos de qualquer usuário.

Nada está no ar hoje. Os dois repositórios rodam localmente: o Docker Compose sobe o MySQL e um container Go de desenvolvimento, e você inicia a API dentro dele. A casca Android está configurada, mas o manifest nunca pede a permissão de localização, então não vou dizer que rodou num celular.

## O que eu tirei de um mapa pela metade

- Pergunte primeiro aos seus dados e pague a API externa só pelo que falta. O limite de 16 lugares é a melhor decisão desse repositório, e custou um `if`.
- Dimensione a estrutura para o problema que está na sua frente. Um filtro para 100 milhões de lugares numa cidade só gastou quase todos os 114 MiB com lugares que não existem.
- Teste uma query geográfica com uma coordenada real antes de confiar nela. Um único ponto 1 km ao norte teria pegado o `POINT(lat, lng)` em um minuto.
- Ligue uma funcionalidade até o banco antes de desenhar a próxima tela. Favoritos, perfil e login são só telas porque eu fiz a casca de tudo primeiro.
