## Contexto

Eu reviso muito código, em dois produtos e dois times. Alguns merge requests mexiam em centenas de arquivos: um que revisei tinha 254, contando os gerados. Uma leitura humana de um diff desse tamanho deixa passar bugs que só aparecem com contexto. Uma leitura ingênua por IA enterra você em ruído.

Ninguém me pediu para construir nada aqui. Montei um pipeline de review porque eu precisava de um, e fui refinando até ele chegar à quarta versão principal.

## O problema

Minhas primeiras versões misturavam duas perguntas numa nota só: esse achado é real, e ele importa? Tudo que ficava abaixo de um limiar era cortado, então sugestões válidas de baixa severidade sumiam junto com o ruído. Uma correção de legibilidade certa não tinha chance ao lado de um blocker.

O segundo problema era o embasamento. O diff sozinho não diz se uma rota nova pula uma checagem de autorização que todas as rotas irmãs fazem. Você precisa abrir o código-fonte e seguir a cadeia de chamadas.

## Como funciona

São 11 etapas em 6 fases. Agentes rápidos e baratos coletam e filtram. Agentes mais capazes analisam. Todo agente é somente leitura e trabalha em worktrees destacadas, no head da branch.

1. **Triagem.** Lê o pedido e checa a elegibilidade. Se o MR está fechado, em rascunho, é automático, trivial ou já foi revisado, o pipeline para.
2. **Contexto.** Junta metadados e SHAs, o diff, a issue vinculada com os critérios de aceite, os `CLAUDE.md` relevantes e a minha lista de falsos positivos conhecidos.
3. **Análise.** Seis agentes leem a mudança em paralelo, um por vertical. Depois os achados são unidos e deduplicados, mantendo a evidência mais forte de cada ponto.
4. **Filtragem.** Um único agente dá uma nota de confiança de 0 a 100 para cada achado, numa só passada. Cada achado só sobrevive se passar do limiar do seu rótulo.
5. **Verificação.** Abre os arquivos reais no head, confere o código, corrige números de linha e confirma que cada sugestão encaixa sem ajuste. O que não se sustenta, cai. Depois checa a elegibilidade de novo, porque o MR pode ter sido mergeado ou alterado enquanto a análise rodava.
6. **Entrega.** Escreve o review (veredito, alinhamento com a issue, achados com rótulo e o que ficou bom) e oferece publicar cada achado como comentário inline.

As seis verticais são correção, segurança e exposição de dados, design e over-engineering, convenções, alinhamento com a issue e legibilidade. Cada uma tem uma lista explícita do que apontar e do que ignorar. As listas de "ignora" pesam tanto quanto as de "analisa": elas impedem a vertical de apontar o que o linter já pega, um bug antigo numa linha que ninguém tocou ou uma ameaça que depende de condições improváveis.

## Decisões-chave

**Confiança é avaliada separada da severidade.** A confiança responde uma pergunta: isso é real? O rótulo responde a outra: o quanto isso importa? Um achado aparece quando a confiança passa do limiar do seu rótulo, e os limiares são assimétricos de propósito:

| Rótulo     | Aparece com confiança |
| ---------- | --------------------: |
| blocker    |                  ≥ 50 |
| question   |                  ≥ 60 |
| issue      |                  ≥ 70 |
| suggestion |                  ≥ 80 |
| nitpick    |                  ≥ 85 |
| praise     |                  ≥ 90 |

Deixar passar um blocker custa caro, então ele aparece com menos certeza. Um nitpick precisa ser quase certo, porque um nitpick errado gasta a confiança de quem lê e não entrega nada.

**Embasado em cinco fontes.** O diff e os arquivos-fonte, a issue vinculada, as convenções versionadas nos `CLAUDE.md`, o histórico do git (blame e log, para pegar regressões) e uma lista local de falsos positivos. As quatro primeiras são compartilhadas pelo time inteiro, então qualquer colega que rode o pipeline numa cópia limpa obtém o mesmo comportamento. A lista de falsos positivos é o único estado pessoal, e fica numa pasta no gitignore.

**Uma lista de falsos positivos que aprende.** Quando dispenso um achado como intencional, o pipeline registra o padrão e por que ele não é problema. Na próxima execução, todos os agentes recebem isso como um "ignora" extra.

**Conventional Comments como formato de saída.** Os rótulos viram os comentários publicados um para um, e uma correção pontual vai como bloco de sugestão que o autor aplica num clique. A régua para cada achado: um colega tem que ficar feliz de receber.

## Resultado

- Cerca de 117 reviews em dois produtos e dois times.
- Pegou um defeito de controle de acesso antes do merge: um endpoint de relatório que ignorava o escopo de acesso por cliente. O pipeline marcou como blocker com confiança 92, depois de verificar na fonte, e a correção entrou antes da release.
- Entre os outros blockers que apareceram, estão páginas que jogavam o usuário para uma tela de erro porque o papel dele não tinha uma permissão de leitura, e uma migration editada no lugar depois de já ter sido aplicada.
- Cada review chega como um arquivo por merge request, e os mesmos achados viram comentários inline sem precisar ser reescritos.

## O que eu levaria adiante

- Precisão vale mais do que cobertura quando uma pessoa lê cada linha. Uma lista curta de achados reais vira ação. Uma lista longa é lida na diagonal.
- Mantenha "isso é real?" e "isso importa?" como notas separadas. Juntar as duas joga fora as correções baratas e certas.
- Verifique na fonte antes de dizer qualquer coisa. O achado começa no diff e se confirma no arquivo-fonte.
