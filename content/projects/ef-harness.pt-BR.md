## Por que eu criei

Agentes de IA escrevem código rápido. E erram com muita confiança, de jeitos bem previsíveis.

Entregue um requisito que ninguém decidiu e o agente escolhe algo plausível, implementa bem, escreve testes que concordam com ele e avisa que terminou. Os testes passam. A feature continua fazendo a coisa errada, porque ninguém decidiu qual era a certa.

Eu esbarrava nisso em features reais, então criei o EF Harness: um plugin open source para Claude Code e omp que transforma essas falhas em portões. Os erros do agente aparecem cedo e por escrito, enquanto ainda custam pouco para corrigir.

## O problema, na prática

Estas são as falhas que eu via repetidas vezes:

| O que dá errado                                                        | Por que acontece                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------- |
| O agente implementa com toda a confiança um requisito **não decidido** | Ninguém forçou a decisão, então o agente preencheu a lacuna       |
| A spec está errada sobre o código e ninguém percebe até o code review  | A spec foi escrita antes de alguém olhar o repositório            |
| "Todos os testes passam" e a feature continua quebrada                 | Os testes foram escritos lendo a implementação                    |
| O agente diz que terminou e confere o próprio trabalho                 | Quem escreveu a mudança tem os mesmos pontos cegos dela           |
| O agente segue o `AGENTS.md` à risca, e o `AGENTS.md` está errado      | Ele cita arquivos que mudaram de lugar e regras que nada verifica |
| 10 builders em paralelo carregam o plano inteiro                       | Um checklist que só cresce, pago por cada fatia                   |

## O que eu fiz: 5 etapas, cada uma um portão

1. **Grill.** Uma entrevista com uma pergunta por vez. Cada decisão fica registrada com o grau de evidência, a opção que perdeu, a premissa mais arriscada e a condição exata que reabriria a decisão.
2. **Docs da feature.** RFC, PRD e índice são escritos _a partir_ dessas decisões. Valor que falta é perguntado, nunca inventado.
3. **Discovery.** Cada referência ao código citada nos docs é conferida no repositório real e marcada como `VERIFIED`, `MOVED`, `CHANGED` ou `FICTION`. Depois o contrato vira arquivos que os builders em paralelo conseguem ler.
4. **Implementação.** Os checks e as provas são definidos antes de qualquer código. Os builders trabalham em fatias paralelas, com um dono por conjunto de arquivos.
5. **Auditoria.** Um revisor novo pega a feature inteira e parte do princípio de que ela está errada até o código provar o contrário.

As etapas 3, 4 e 5 corrigem o RFC e o PRD no próprio documento, então o próximo repositório lê o que de fato foi entregue.

## As decisões que deram forma ao plugin

### Uma pergunta por vez

Mande 10 perguntas de uma vez e a pessoa passa a responder correndo para acabar a lista. Por isso o grill faz uma só, baseada em algo que leu, com 2 a 4 opções reais, o custo de cada uma e uma recomendação.

O campo `Would reopen if` é o que faz o discovery se corrigir sozinho. Se uma referência volta como `FICTION` e bate com essa condição, a decisão é reaberta pelos próprios termos. Ninguém precisa discutir se aquilo importa.

### Todo check diz qual é a prova

Na etapa 4, cada check precisa nomear o teste específico cujo exit code resolve a questão. "A suíte está verde" não vale. Check vago vira asserção vaga que passa, então a skill se recusa a escrever um.

Antes de implementar, uma varredura passa por 13 requisitos que ninguém escreve (autorização, idempotência, concorrência, contrato de erro, ciclo de vida dos dados e outros) e exige uma resposta para cada um. "Já coberto por X" é uma resposta válida. Silêncio não é.

### Um único portão de auditoria, e adversarial

Pensei em colocar um agente verificador em cada etapa: inspetores de convenção, checadores de completude da spec. Desisti. O valor deles foi para a varredura, onde agir sobre um achado é barato.

Sobrou uma auditoria só, que caça os defeitos que uma suíte verde esconde: um teste que continuaria passando se o comportamento voltasse atrás, um default destrutivo num campo omitido, nil contra vazio. Builder nunca verifica o próprio trabalho.

Também deixei de fora um júri de agentes votando. Leitores em paralelo ajudam quando enxergam coisas diferentes (scouts com lentes críticas diferentes), e quem decide o produto continua sendo a pessoa.

### Código determinístico só onde ele ganha da prosa

A versão 0.1 era só markdown. Na 0.2 entrou um único executável: o `ef-check`, um script Node sem dependências que cada repositório copia para dentro. São 7 gates determinísticos para o rulebook (anchors, commands, budget, routing, checks, single-source, bindings), mais um gate de feature para os checklists.

Ele roda no CI e, por um hook, depois de cada edição de markdown que o agente faz. Uma citação quebrada volta para o agente no mesmo turno em que foi escrita. Sem servidor MCP, sem chamada de modelo, sem rede.

> [!NOTE]
> Num repositório real com 76 ADRs, a primeira execução apontou 67 erros. Com uma allowlist de 3 linhas marcando os ADRs como registros históricos, sobraram 5, e os 5 eram verdadeiros: um caminho desatualizado, um rulebook de 499 linhas carregado em toda sessão, uma invariante sem check, um `CLAUDE.md` que nunca carregava o `AGENTS.md` e nenhum bloco de bindings.

### Dividir o checklist por quem lê

Com um checklist num arquivo só, cada builder em paralelo pagava pelos checks de todas as outras fatias, pelo contrato inteiro e pelo histórico. Numa feature real com 10 fatias e 60 checks, eram 15k tokens por builder, e só algumas centenas eram dele.

Então o checklist passou a ser dividido por leitor:

```text
.ef/<feature>/
  checks.md               o índice: requisitos, tabela de fatias e de contrato
  contract/<topic>.md     o contrato, um arquivo por tema
  slices/S<n>-<slug>.md   Owns:, Reads:, os checks e as provas
  verification.md         varredura e cobertura, inteiras para o auditor
  log.md                  histórico, só acrescenta
```

Hoje um builder carrega uns 4k tokens. A divisão só é segura porque é verificada: o gate de feature falha com id duplicado, check sem prova, alvo de `Reads:` que não existe ou caminho com dois donos.

### Sua stack, declarada uma vez

O plugin não tem nenhum comando fixo no código. Cada repositório declara os gates, o test runner e as convenções num bloco de bindings no `AGENTS.md`. Se o bloco não existe, o plugin propõe os gates a partir do task runner e do CI e pergunta. Uma prova que não roda é pior do que nenhuma prova.

## Resultado

Usei o plugin de ponta a ponta no CliniPay, um sistema de pré-aprovação com várias financeiras que construí em cerca de 30 horas.

|                          | CliniPay                |
| ------------------------ | ----------------------- |
| Decisões registradas     | 95 (47 tomadas por mim) |
| Checks com prova nomeada | 247                     |
| Auditorias adversariais  | 3: FAIL → FAIL → PASS   |

As 2 auditorias reprovadas eram justamente o objetivo. Elas pegaram vazamento de dados e um servidor de dev exposto na rede antes de eu dar o trabalho por encerrado.

O EF Harness tem licença MIT e está na v0.3.0, depois de 3 releases entre outubro e novembro de 2026. O mesmo repositório instala como plugin do Claude Code e do omp, com os hooks incluídos.

## O que eu levaria adiante

- Requisito não decidido é o bug mais caro que existe, e ele nunca aparece no code review. Feche as decisões antes do código.
- Agente não deveria corrigir a própria prova. Um revisor novo e desconfiado vale mais que vários complacentes.
- Escreva checks determinísticos só onde a prosa continua falhando, e mantenha o resto legível.
