Os relatórios agendados do EdgeDNS, o SaaS de segurança DNS da Starti para MSPs, leem de views materializadas no ClickHouse por granularidade de tempo, em vez do log bruto de queries DNS, e saem por e-mail em CSV e PDF. Três semanas depois, coloquei o design num teste de carga com 1,5 bilhão de linhas. Com cache quente, as categorias mais bloqueadas saíram 85× mais rápido da view do que do log bruto, 30 dias de tráfego diário de um cliente com 637 milhões de linhas voltaram em 13 ms em vez de 1,10 s, e o teste achou a única listagem que estourava a memória.

Até esse projeto, os clientes do EdgeDNS tinham um jeito só de tirar os próprios dados de lá. A plataforma registra cada query DNS que os dispositivos deles fazem, e a página de relatórios oferecia uma exportação manual desses logs em CSV, então um gestor de TI que quisesse mostrar as ameaças bloqueadas do mês para um executivo tinha que exportar e montar tudo sozinho. A gente queria relatórios agendados em CSV e PDF, entregues por e-mail, começando com três: ameaças em tempo real, resumo executivo e atividade por usuário.

Eu fui o driver, da sessão de discovery ao modelo de dados, à API de relatórios, ao pipeline de PDF e às telas de relatório. Um colega construiu o serviço de renderização que transforma uma página em PDF, e outro construiu a tabela com cursor compartilhada que as telas usam. A maior parte deste artigo é sobre o que aconteceu três semanas depois, quando eu coloquei o que tinha construído num teste de carga de 1,5 bilhão de linhas e achei uma query que até hoje não teve a correção em produção.

## Views materializadas por granularidade de tempo, decididas no primeiro dia

O log bruto tem uma linha por query DNS, então um relatório que lê direto dele faz um trabalho proporcional ao tráfego do cliente. Ler só o bruto era a opção mais simples, mas qualquer rollup adicionado depois começaria sem histórico, e uma materialized view por relatório viraria uma bagunça para manter. Fui de famílias organizadas por granularidade: poucos rollups compartilhados por cliente e dia, mais um conjunto pequeno de dimensões limitadas, que várias métricas de relatório leem. A primeira versão teve três: segurança e bloqueios, tráfego, e atividade por usuário e por dispositivo, que são duas views.

Uma família continua pequena se nunca tiver domínio, nome consultado ou IP na chave, porque essas colunas explodem o rollup de volta numa tabela bruta, então o drill-down por domínio continua no dado bruto, limitado pela janela e pelos filtros. O custo que eu aceitei foi na escrita: somando as views que o código já tinha para produtividade, cada insert no log bruto agora alimenta dez delas.

```diagram wide Cada insert alimenta as views por granularidade; os tiles de relatório leem as views, e só a listagem e os drill-downs tocam o log bruto
<svg viewBox="0 0 720 336">
  <title>Dos resolvers DNS ao log bruto, às views e a quem lê</title>
  <edge d="M160 92 H198" class="c1" packet="1.6"/>
  <edge d="M370 92 C398 92 398 61 423 61" class="c5" packet="1.6" delay="0.3"/>
  <edge d="M370 92 C398 92 398 121 423 121" class="c5" packet="1.6" delay="0.6"/>
  <edge d="M370 92 C398 92 398 181 423 181" class="c5" packet="1.6" delay="0.9"/>
  <edge d="M280 124 V260" class="c2"/>
  <edge d="M560 236 V260" class="accent" packet="1.4"/>
  <node x="10" y="60" w="150" h="64" icon="server" label="Resolvers DNS" sub="logam cada query" class="c1"/>
  <node x="200" y="60" w="170" h="64" icon="database" label="Log bruto" sub="uma linha por query" class="c3"/>
  <group x="405" y="14" w="310" h="222" label="Views por granularidade" icon="layers" class="c5"/>
  <node x="425" y="36" w="270" h="50" icon="shield" label="Segurança e bloqueios" sub="por categoria e hora" class="c5"/>
  <node x="425" y="96" w="270" h="50" icon="trend" label="Tráfego" sub="por cliente e dia" class="c5"/>
  <node x="425" y="156" w="270" h="50" icon="users" label="Usuários e dispositivos" sub="2 views: usuário e dispositivo" class="c5"/>
  <text x="560" y="226" class="sm mid muted">mais 6 views antigas: 10 por insert</text>
  <node x="160" y="262" w="240" h="58" icon="list" label="Listagem, drill-downs" sub="leem o bruto, janela limitada" class="c2"/>
  <node x="425" y="262" w="270" h="58" icon="chart" label="Tiles, CSV, PDF" sub="leem as views" class="accent"/>
</svg>
```

Eu também desenhei uma retenção em dois níveis, 90 dias para o log bruto e 18 meses para os agregados, e coloquei isso nas migrations. Três dias depois eu tirei os TTLs, porque a retenção naquele cluster é do time de ops, que apaga linhas na mão, no tempo deles. Uma view só enxerga os inserts feitos depois que ela existe, então cada família também ganhou um script de backfill, rodado uma vez no deploy a partir de um runbook.

## Um teste de carga com 1,5 bilhão de linhas, três semanas depois

Em meados de julho as views já estavam rodando em dev e os PDFs renderizavam, e ninguém tinha medido nada daquilo em escala. Então eu montei um teste de carga no pior caso que eu conseguia defender: 1,5 bilhão de linhas em 30 dias, em quatro clientes reais de uma mesma conta, com os IDs reais de usuários e dispositivos e tráfego sintético. O maior cliente tinha 637 milhões de linhas nesses 30 dias, mais do que qualquer conta real pode mandar num mês.

Os scripts antigos de insert gravavam strings constantes, que comprimem umas mil vezes melhor do que tráfego real e fazem qualquer leitura parecer barata, e o meu próprio seeder levaria umas oito horas. Então os dados foram gerados dentro do próprio banco, com domínios numa curva de Zipf sobre uma cauda longa de subdomínios aleatórios, tráfego em horário comercial com queda no fim de semana e bloqueios que batiam com o método de bloqueio. O conjunto inteiro levou umas duas horas, porque cada insert também alimentava as views ao vivo. No meio do caminho, apagar um único cliente acabou reescrevendo as 637 milhões de linhas de outro, por vinte minutos, até eu matar o processo. As queries rodaram com os limites de produção, teto de 10 GB de memória por query e 60 segundos para leituras interativas, numa workstation de dev.

## As views aguentaram

No maior cliente, com cache quente:

| Leitura agregada                 | Log bruto |    View |     Linhas lidas | Ganho |
| -------------------------------- | --------: | ------: | ---------------: | ----: |
| Tráfego diário, 30 dias          |    1,10 s | 0,013 s |     637 mi → 120 |  ~84× |
| Top 10 categorias bloqueadas     |    0,51 s | 0,006 s | 637 mi → 126 mil |  ~85× |
| Ranking de atividade por usuário |    21,4 s |  1,85 s |   637 mi → 5.970 |  ~11× |

A comparação que mais me importava era entre clientes. Do menor cliente (169 milhões de linhas) para o maior, a leitura no bruto cresceu de 8 a 20 vezes, enquanto as views de segurança e de tráfego ficaram abaixo de 0,1 s nos dois, com cache frio. A view por usuário foi de 1,8 s para 4 s com cache frio, porque ela guarda uma linha por usuário por dia, com uma contagem aproximada de domínios distintos em cada uma.

```chart A leitura no bruto cresceu 16 vezes com o cliente; a view quase não se mexeu
title: Tráfego diário de 30 dias, cache frio
unit: s
Bruto, cliente de 169 mi | 0,24 | muted
Bruto, cliente de 637 mi | 3,89 | bad
View, cliente de 169 mi | 0,03 | c5
View, cliente de 637 mi | 0,09 | accent
```

## A listagem não aguentou

A listagem de logs, a página onde o cliente rola pelas queries brutas, estourava a memória em qualquer janela maior que mais ou menos um dia no maior cliente. O menor cliente também falhava em 30 dias, e filtrar só ajudava enquanto o resultado continuava pequeno.

```chart O penhasco fica em algum lugar entre 30 e 115 milhões de linhas; passou disso, a listagem morre no teto de 10 GB
title: Linhas que a listagem precisou guardar, e o que aconteceu
unit: mi linhas
1 dia, cliente grande: 2,3 s | 25,4 | ok
30 dias, cliente pequeno, bloqueios: 18 s | 30 | ok
30 dias, cliente grande, bloqueios: morreu | 115 | bad
30 dias, cliente pequeno: morreu | 169 | bad
7 dias, cliente grande: morreu | 178 | bad
30 dias, cliente grande: morreu | 637 | bad
```

## Uma window function, 9,32 GiB

A query parecia inofensiva (simplificada, com os nomes trocados):

```sql
SELECT *, count() OVER () AS total
FROM raw_query_log
WHERE client = ? AND day BETWEEN ? AND ?
ORDER BY timestamp DESC
LIMIT 50 OFFSET 0
```

Por que uma página de 50 linhas precisa de gigabytes? Porque o `count() OVER ()` não tem partição, então, para carimbar um total em 50 linhas, o banco primeiro guarda em memória cada linha que bate com o filtro, com todas as colunas, e o `LIMIT` não consegue ser aplicado antes da janela. No maior cliente, a query pediu 9,32 GiB e morreu no teto. Subir o teto só muda o penhasco de lugar, já que materializar tudo dá uns 90 GiB, mais do que a máquina inteira tem. Um `count(*)` simples sobre as mesmas linhas levou 104 ms, então a varredura era barata e o problema todo era a window function.

```diagram wide O total obriga o banco a guardar todas as linhas antes de ficar com 50; um cursor keyset lê uma página e para
<svg viewBox="0 0 720 306">
  <title>Página com offset e total na janela, contra um cursor keyset</title>
  <text x="2" y="22" class="caps bad">Página offset com total</text>
  <edge d="M166 82 H184" class="bad" packet="1.6"/>
  <edge d="M350 82 H368" class="bad" packet="1.6" delay="0.5"/>
  <edge d="M534 82 H552" class="dash"/>
  <node x="2" y="34" w="164" h="96" icon="database" label="Lê a janela" sub="637 mi de linhas" class="c3"/>
  <node x="186" y="34" w="164" h="96" icon="layers" label="Conta tudo" sub="guarda cada linha" class="bad"/>
  <node x="370" y="34" w="164" h="96" icon="filter" label="Ordena, pega 50" sub="nunca chega aqui" class="muted"/>
  <node x="554" y="34" w="164" h="96" icon="cross" label="Pede 9,32 GiB" sub="morre no teto de 10 GB" class="bad"/>
  <text x="360" y="156" class="sm mid muted">Um count(*) simples nas mesmas linhas: 104 ms.</text>
  <text x="2" y="182" class="caps accent">Cursor keyset</text>
  <edge d="M166 242 H184" class="accent" packet="1.6"/>
  <edge d="M350 242 H368" class="accent" packet="1.6" delay="0.5"/>
  <edge d="M534 242 H552" class="accent" packet="1.6" delay="1"/>
  <node x="2" y="194" w="164" h="96" icon="search" label="Pula até o cursor" sub="chave cliente + tempo" class="c1"/>
  <node x="186" y="194" w="164" h="96" icon="list" label="Lê uma página" sub="50 linhas, mais novas" class="c1"/>
  <node x="370" y="194" w="164" h="96" icon="link" label="Próximo cursor" sub="sem contagem total" class="c1"/>
  <node x="554" y="194" w="164" h="96" icon="check" label="Pico de 1,67 GB" sub="próximas: 0,47 GB" class="ok"/>
</svg>
```

## A correção que eu desfiz na noite seguinte

Em 14 de julho eu troquei as páginas com offset das três leituras mais pesadas por um cursor opaco de mão dupla, sem total. Na listagem isso virou um keyset de verdade: pula para depois do último timestamp visto, com um critério de desempate, e lê a próxima página direto da chave primária. A tela ficou com Anterior e Próximo e perdeu o "página 7 de N" e a ordenação por qualquer coisa que não fosse o tempo. No teste de carga, a primeira página teve pico de 1,67 GB e as seguintes, de 0,47 GB.

Na noite seguinte eu reverti isso na listagem. É a página mais usada do app, e eu não queria que ela mudasse nessa release. O cursor ficou no ranking de atividade por usuário e em outro relatório pesado, onde ele se pagava: no teste de carga, o ranking de usuários da conta inteira foi de 7,3 s com cache frio e 2,95 GB para 3,66 s.

O revert também trouxe a window function de volta, e ela continua em produção. A listagem abre num único dia, o que é seguro, mas uma janela larga num cliente grande ainda bateria no teto. Deixei isso registrado como risco conhecido, com a correção já escrita e medida.

## Pedir 90 dias dá erro

Em setembro eu limitei toda janela de relatório analítico a 30 dias. Um pedido de 90 dias recebe erro, porque quem pediu 90 dias nunca pode receber 30 dias de dados com o rótulo de 90, e as datas gravadas ficam exatamente como vieram, já que elas compõem a chave que deduplica as exportações. O agendamento trimestral teve que sair, porque toda execução estouraria o limite. O limite não cobre a listagem de logs, o que é mais um motivo para aquele risco estar escrito.

## Dois bugs que eram meus

O script de backfill limitava só o começo da janela. Rodado depois que as views entraram no ar, que é o único momento em que alguém rodaria ele, o script somava de novo dias que as views já tinham capturado, e como os estados agregados se somam, a inflação era silenciosa e permanente. Eu peguei isso em agosto, antes da release: num schema de rascunho reproduzindo a ordem real do deploy, a versão antiga lia 2,0 vezes as linhas brutas no dia que já estava ao vivo. A correção limita as duas pontas a um dia de corte passado como parâmetro da query, sem valor padrão, então esquecer dele dá erro na hora.

```diagram wide Com as duas pontas limitadas, o backfill e as views ao vivo nunca contam o mesmo dia
<svg viewBox="0 0 720 290">
  <title>Janela do backfill antes e depois da correção do dia de corte</title>
  <rect x="322" y="22" width="156" height="126" rx="10" class="bad fill"/>
  <line x1="330" y1="16" x2="330" y2="258" class="muted dash"/>
  <text x="336" y="16" class="sm muted">dia do corte</text>
  <text x="10" y="18" class="caps bad">Antes</text>
  <node x="10" y="30" w="460" h="50" icon="refresh" label="Backfill" sub="últimos 90 dias, sem fim" class="c3"/>
  <node x="330" y="90" w="380" h="50" icon="layers" label="Views ao vivo" sub="do dia do corte em diante" class="c5"/>
  <text x="400" y="166" class="sm mid bad">contado duas vezes: 2,0× o bruto</text>
  <text x="10" y="192" class="caps ok">Depois</text>
  <node x="10" y="202" w="316" h="50" icon="refresh" label="Backfill" sub="termina na véspera do corte" class="c3"/>
  <node x="334" y="202" w="376" h="50" icon="layers" label="Views ao vivo" sub="o dia do corte é só delas" class="c5"/>
  <text x="360" y="280" class="sm mid ok">1,0× em todo dia, e sem a data de corte o script nem roda</text>
</svg>
```

O outro foi fuso horário. O dia saía no horário de São Paulo e a hora saía em UTC, então um evento às 23h em São Paulo era gravado no dia certo às 2 da manhã, e aparecia 21 horas fora do lugar na timeline de ameaças e no heatmap. A query de uma view fica congelada quando ela é criada, então corrigir significou recriar as famílias.

## Como eu trabalhei com o agente

Construí isso com um agente de código. As decisões saíram de uma sessão de discovery em que ele me entrevistou galho por galho, depois ele escreveu, e eu revisei e devolvi até ficar certo. Ele também rodou o seed e o benchmark sob a minha direção. Eu li os planos de query antes de confiar numa conclusão, e um dos relatórios chegou a chamar de estouro de memória uma leitura de 5 GB com teto de 10 GB, e teve que voltar atrás.

## Onde está hoje

O trabalho foi integrado na branch de release no fim de agosto de 2026 e saiu no fim de setembro: 18 endpoints de relatório no primeiro handoff da API, agendamento para um cliente, um grupo de clientes ou a conta inteira, entrega por e-mail com links que expiram em 48 horas, e PDFs que um navegador headless renderiza a partir das mesmas páginas de relatório que o app mostra.

Parte do plano não saiu. Não existe retenção automática, o relatório de compliance continua no roadmap, e eu tirei a comparação com o ano anterior porque ainda não existem 18 meses de agregados. O teste de carga foi sintético e rodou numa workstation, e a mistura de domínios dele é mais comportada do que tráfego real de malware, que consegue inventar subdomínios aleatórios sem fim.

## O que 1,5 bilhão de linhas me ensinou

- Um teste de carga depois do design ainda vale o tempo. Esse confirmou as views e achou o único bug que ninguém estava procurando.
- `LIMIT` não salva uma query de uma window function sem partição, então olhe o que o banco precisa guardar antes de conseguir parar.
- Um rollback é uma decisão com custo. Escreva o risco do lado dela, junto com a correção que está esperando.
- Limite um backfill nas duas pontas, e faça ele se recusar a rodar sem a data de corte.
