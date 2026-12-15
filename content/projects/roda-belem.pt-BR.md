## Contexto

O Roda Belém é um mapa colaborativo de acessibilidade para Belém, minha cidade. Construí na UFPA em 2023: uma API em Go, um app em SvelteKit que também roda como app Android e uma landing page pequena.

A pergunta por trás dele parece simples: "dá para eu entrar ali?" Para quem usa cadeira de rodas, para uma pessoa cega ou para uma pessoa surda, um selo genérico de "acessível" não responde.

## O problema, na prática

"Esse lugar é acessível?" não se responde com sim ou não. Um lugar com rampa e sem banheiro adaptado serve para uma passada rápida e falha numa visita longa. E o que um cadeirante precisa tem pouco a ver com o que uma pessoa surda precisa.

Em cima disso, havia 3 problemas práticos:

- **Não existia base de dados**, então os lugares tinham que vir do Google Places e os dados de acessibilidade de quem já esteve lá.
- **O uso é na rua**, no celular e no 4G, então cada byte baixado tem que valer a pena.
- **Mover o mapa é constante.** Cada movimento dispara uma busca por lugares próximos, e os mesmos lugares voltam toda hora.

## O que eu fiz, e por quê

### 12 critérios concretos no lugar de uma nota

Descartei a ideia de uma nota única de acessibilidade. Os lugares são marcados com 12 critérios que a pessoa consegue usar na prática:

|                           |                                      |                               |
| ------------------------- | ------------------------------------ | ----------------------------- |
| Rampa                     | Elevador                             | Banheiro adaptado             |
| Sinalização em Braille    | Piso tátil                           | Vaga reservada                |
| Mesas e balcões adaptados | Cadeira de rodas disponível no local | Libras                        |
| Cão-guia permitido        | Acessibilidade online                | Acesso a tecnologia assistiva |

Uma nota em estrelas tira a média justamente do detalhe que alguém precisa. Com critérios, o cadeirante filtra por rampa e banheiro, e a pessoa surda filtra por Libras. No mapa, os lugares avaliados como acessíveis ganham marcadores SVG verdes, então a resposta aparece antes de qualquer toque.

### A busca geográfica fica no SQL

O caminho fácil era carregar os lugares da cidade na API e filtrar em Go. Joguei isso para o MySQL 8:

```sql
-- lugares próximos: o MySQL lê POINT(x, y) como longitude, depois latitude
WHERE ST_DISTANCE_SPHERE(POINT(lng, lat), POINT(?, ?)) <= ?
-- "todo lugar com rampa"
WHERE FIND_IN_SET(?, accessibility_features)
```

A API nunca carrega uma cidade inteira na memória para jogar a maior parte fora. O filtro de acessibilidade também é resolvido no servidor, então um celular no 4G só baixa os lugares que batem.

Um erro que é meu: a query no repositório está escrita `POINT(lat, lng)`, com a latitude primeiro. O MySQL espera a longitude primeiro, então em Belém um lugar 1 km ao norte aparece a 663 m e o círculo de busca se estica para norte e sul. Em qualquer lugar com longitude acima de 90°, a query falha de vez. A ordem acima é a correta.

### sqlc no lugar de ORM

As queries ficam em arquivos SQL comuns, e o sqlc compila tudo num pacote Go tipado. Eu leio e ajusto exatamente a query que roda, e o compilador pega uma coluna que não existe. O custo é gerar o código de novo a cada mudança de query, o que é um comando.

### Um cuckoo filter entre o Google Places e o MySQL

Cada movimento do mapa pergunta ao Google pelos lugares próximos, e a maior parte do que volta já está no banco. O caso de uso de busca mantém um cuckoo filter com espaço para 10 milhões de IDs de lugares. Cada ID que o Google devolve é conferido nele, e só os que ele ainda não viu são salvos no MySQL. Ele responde "já vi esse?" em tempo constante, em cerca de 32 MB, então mover o mapa de novo não vira gravação duplicada. A chamada ao Google em si continua: ela acontece a cada movimento.

### Ports and adapters, onde compensa

O domínio declara as interfaces de gateway para lugares, avaliações e usuários. Os casos de uso dependem só delas, e os repositórios MySQL as implementam. Trocar o banco mexe em um diretório só. Um middleware JWT protege as rotas que alteram dados.

### Um app para web e Android

O front é SvelteKit com Capacitor, então o mesmo código roda no navegador e como app Android. A geolocalização passa pelo Capacitor e cai para a API do navegador na web. A chave do Google Maps é injetada no servidor e nunca vai no bundle.

## Resultado

É um alpha, e não está mais no ar. Prefiro dizer isso com todas as letras.

- **Funcionando:** o mapa com marcadores próprios, geolocalização, descoberta de lugares próximos, filtro de acessibilidade, favoritos, perfil e busca.
- **A API está completa:** CRUD de lugares, avaliações e usuários, filtro geográfico e de acessibilidade, favoritos, pontos de usuário e autenticação JWT.
- **Ainda não ligado:** o formulário de login nunca chama a API, e o envio de avaliação e a página individual do lugar não chegaram a ser feitos. Paginação só existe nas queries de avaliações, e a validação das requisições é fraca.

O app levou 24 commits entre abril e julho de 2023, e a API levou 26 entre maio e julho. A instância hospedada não existe mais, e os dois repositórios rodam localmente (a API com Docker Compose).

## O que eu levaria adiante

- Modele a pergunta que a pessoa de fato faz. Critérios concretos ganham de uma nota que os esconde.
- Coloque conta geográfica e filtro no banco, perto dos dados, e mande para o celular só o que ele mostra.
- Confira o que você já tem antes de salvar o que uma API externa devolve. Melhor ainda, confira antes de fazer a chamada.
