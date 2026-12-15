## Contexto

O produto é uma SaaS de segurança DNS vendida por MSPs. Alguns parceiros queriam mais do que gerenciar os próprios clientes. Queriam revender o produto com a marca deles, para contas deles, pelo preço que eles definissem.

A plataforma não tinha como representar isso. As contas eram planas, o campo de parceiro era só um rótulo e o billing conhecia uma única unidade: o dispositivo. Então toda revenda passava pelo nosso suporte, por uma planilha e por uma fatura digitada à mão.

Assumi a feature de ponta a ponta. Conduzi o discovery de produto com o CPO e com stakeholders de vendas, customer success e financeiro, escrevi o RFC e o PRD, modelei os dados e construí a API e a maior parte da UI.

## O problema

Um revendedor é uma empresa no meio do caminho entre nós e os clientes dele. Essa frase sozinha quebra muita premissa.

- Duas relações de cobrança precisam conviver. Nós cobramos o distribuidor, e o distribuidor cobra as contas dele. Cada lado só enxerga o dinheiro que é seu.
- Distribuidores vendem em unidades diferentes. Um cobra por dispositivo, outro por cliente, um terceiro por ponto de acesso da rede, e um distribuidor híbrido faz os três ao mesmo tempo.
- O distribuidor precisa de cotas para distribuir, de um white label que as contas herdam e de um jeito de entrar numa conta para ajudar (impersonação). Cada uma dessas ações precisa ficar auditada.

O plano de testes de QA que escrevi abre com a frase que definiu o nível de exigência: falha aqui vaza dinheiro.

## Decisões-chave da v1

**Um motor de preço para três unidades.** O motor existente percorria faixas de preço incrementais e abatia pacotes pré-pagos, só para dispositivos. Pesei três conjuntos paralelos de tabelas de preço contra uma reescrita genérica do núcleo. Acabei generalizando o mesmo percurso para clientes e pontos de acesso, diferenciado por um modo de cobrança na tabela de preço, e a invariante em que todo mundo já confiava continuou intacta.

**Faturas em dois níveis.** O distribuidor recebe de nós uma fatura consolidada por período, com um grupo de itens por modo de cobrança: três para um distribuidor híbrido, um para um fixo. Ele, por sua vez, emite uma fatura individual para cada conta, no modo daquela conta. Os totais são por perspectiva e nunca somam modos diferentes, porque dispositivos mais pontos de acesso é um número que ninguém consegue explicar.

**Fixo ou híbrido é porta de mão única.** O modo é escolhido no onboarding. Um distribuidor fixo pode virar híbrido, mas a volta é bloqueada, porque deixaria órfãs as contas já cobradas em outros modos.

**O distribuidor só pode negar o que nós liberamos.** Distribuidores montam o próprio catálogo de planos, e cada feature tem uma flag que diz se ela pode ser revendida. Para as restrições de feature, preferi tornar polimórfica a tabela existente (exatamente uma de duas colunas de plano preenchida) a criar uma tabela irmã. É uma tabela de junção simples, e a checagem no middleware continuou trivial. Deixei escrito o gatilho que me faria desfazer isso: bugs recorrentes na constraint.

**Premissas com dono e gatilho de invalidação.** O RFC listava 22 premissas, cada uma com dono, nível de confiança e o evento que a derrubaria. Ele passou por três iterações em duas semanas e absorveu propostas personalizadas de onboarding, o catálogo de planos do distribuidor e a visão de billing híbrida antes de a implementação começar.

## Dogfooding e 44 decisões

A v1 foi para produção em maio de 2026. Usando a feature internamente, apareceram cinco problemas que me incomodaram:

1. A dona da plataforma não estava no modelo. Os casos de uso carregavam ramos só de admin para tratar o nosso próprio caso.
2. O enforcement não conhecia modos de cobrança. Os limites de requisição eram globais, então um distribuidor híbrido não tinha limite por modo.
3. Os textos misturavam escopo de conta com escopo de distribuidor, e o formulário que promove uma conta a distribuidor tinha um bug no botão de voltar.
4. Pedidos de cota extra chegavam pelo WhatsApp e eram aplicados à mão, sem trilha de auditoria.
5. Admins precisavam impersonar um distribuidor só para ver a árvore de contas dele.

Então conduzi uma sessão de design estruturada para a v1.3 e fechei 44 decisões, ramo por ramo, do schema à UX. As que deram forma ao resultado:

- **A regra de ouro do isolamento.** Um distribuidor nunca vê o billing nem as contas de outro distribuidor. Só super-admins passam por cima dela.
- **A sessão mudou de ideia, de propósito.** No começo troquei o teto global de requisições por um teto por modo. Quarenta perguntas depois, derrubei esse também: o limite de requisições é sempre por unidade (vem do plano, com override opcional por conta), e o total é derivado. Dois limites gravados seriam duas fontes da verdade.
- **Cada grupo percorre as próprias faixas.** O uso próprio de um distribuidor híbrido e o uso revendido são grupos separados. Os pacotes pré-pagos cobrem primeiro o uso próprio, depois o grupo revendido, e cada grupo percorre as próprias faixas de preço. Isso permite que a negociação para uso próprio seja diferente da negociação para revenda.
- **Pedido de cota mora no produto.** A conta pede mais, a conta-mãe aprova numa caixa de entrada, e a mudança passa pelo fluxo normal de atualização com registro de auditoria.
- **Fechada quer dizer congelada.** O fechamento de um distribuidor acontece em cascata: a fatura consolidada mais a fatura de cada conta ativa, numa única transação. Cada fatura fechada é renderizada a partir do snapshot congelado, nunca de um recálculo ao vivo.

```text
plataforma
└─ distribuidor (fixo | híbrido)   1 fatura consolidada por período
   ├─ uso próprio                  percorre as faixas do próprio plano
   └─ contas                       1 fatura cada, no próprio modo
                                   dispositivo | cliente | ponto de acesso
```

## Resultado

| Antes                                       | Depois                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| Revenda tratada pelo suporte e por planilha | Distribuidores entram, definem preços e faturam contas dentro do produto   |
| Faturas de revenda digitadas à mão          | Faturas em dois níveis fechadas pela plataforma e congeladas no fechamento |
| Aumento de cota pelo chat, sem rastro       | Pedidos dentro do app, com aprovação e log de auditoria                    |

- O canal de revenda está aberto, e o faturamento manual acabou.
- As telas de billing mostram de onde vem cada centavo: linha do tempo de consumo, a faixa de preço em que você está, o que os pacotes cobrem, custo por cliente e a projeção do ciclo. Desde o lançamento, geraram zero tickets de suporte e um bug pequeno, já corrigido.
- A v1 foi para produção em maio de 2026 e a v1.3 em julho de 2026, na API e no app.

## O que eu levaria adiante

- Escreva as premissas junto com o que as derrubaria. Quando o dogfooding provou que algumas estavam erradas, eu sabia exatamente quais decisões reabrir.
- Uma cobrança tem que se explicar sozinha. Se alguém precisa do suporte para entender uma fatura, o bug é a fatura.
