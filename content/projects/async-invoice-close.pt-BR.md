## Contexto

Em cada dia de ciclo de cobrança, o financeiro fecha as faturas de todas as contas faturáveis numa única ação. Fechar é irreversível: a fatura fechada fica congelada e segue para o cliente.

Essa ação era uma única requisição HTTP síncrona. O navegador ficava com ela aberta enquanto o servidor resolvia cada conta daquele dia de ciclo, gravava uma fatura por conta e devolvia todos os resultados de uma vez.

## O problema

Na escala-alvo de 5.000 contas, a requisição passava do timeout do gateway, de uns 60 s. O navegador recebia um 504 enquanto o servidor continuava gravando por trás. Ou seja: o operador via um erro, as faturas continuavam fechando, e não havia id de job nem lista do que já tinha fechado.

Eram três falhas:

1. **Timeout no meio da gravação** de uma ação que não dá para desfazer.
2. **Nenhuma previsão.** Ninguém conseguia ver quantas contas, nem quanto dinheiro, uma execução ia afetar antes de apertar o botão.
3. **Payload sem limite.** Milhares de linhas voltavam de uma vez, inchando a resposta e a renderização.

Aí encontrei uma complicação que o novo contrato não mencionava. Um distribuidor não fecha como uma fatura só. O fechamento cascateia para a fatura consolidada mais a fatura de cada sub-conta ativa, numa única transação atômica. O contrato assumia uma conta, uma fatura.

O frontend já tinha ido para produção com o novo fluxo. Nada fecha sem um enfileiramento bem-sucedido, então entregar o front antes não trazia risco para os dados. O desenho da API ficou comigo.

## Decisões-chave

Conduzi uma sessão de design que fechou 16 decisões, cada uma com as alternativas que descartei e o motivo.

```text
escopo → preview (não grava nada) → enfileira (devolve um id de job)
       → consulta a cada 3 s → relatório paginado
       ↺ recarregou a página: reconecta ao job ativo
```

**O estado do job mora no banco.** Espelhei os jobs de exportação de relatório que já existiam: uma tabela de estado no MySQL, com a fila servindo só de transporte. Estado só no Redis não permitia paginar o relatório nem retomar depois de um restart. Um modelo híbrido criava duas fontes da verdade para reconciliar depois de uma queda.

**Uma unidade é uma conta de nível superior.** Um distribuidor conta uma vez, e a cascata é interna àquela unidade. Contar as sub-contas separadamente duplicaria o dinheiro, já que o valor consolidado já as inclui, e o progresso pularia N de uma vez num único commit. Aninhar as sub-contas exigiria uma mudança de contrato que o frontend não tinha.

**Pula e segue.** Uma conta que falha vira um item pulado com o motivo, e a execução continua. "Falhou" fica reservado para erro fatal. Uma conta instável nunca deixa as outras 4.999 presas depois de commits irreversíveis.

**As linhas de item são o cursor de retomada.** Se o worker morre, a fila reenfileira o job. Ao voltar, ele pula as unidades que já têm linha e inicializa os contadores a partir delas. Um reprocessamento idempotente simples seria mais fácil, mas os fechamentos de antes da queda apareceriam como "já fechada" e bagunçariam o relatório.

**O preview conta exato e estima o dinheiro.** As contagens de elegíveis e pulados, quebradas por motivo e por plano, são agregações exatas e baratas. O valor total é aproximado e vem sinalizado como tal, calculado a partir da última fatura fechada de cada conta. Um total exato no preview exige rodar o cálculo pesado de billing por conta que estávamos justamente mandando para um worker. O próprio preview daria timeout em 5.000 contas. A escolha era entre um número exato que demora tanto quanto o fechamento e um aproximado agora. O valor exato aparece no job durante a execução.

**Um job ativo por data de fechamento.** Enfileirar a mesma data de novo devolve o job que já está rodando, o que evita varreduras duplicadas e disputa pelo mesmo conjunto de contas. Datas diferentes continuam rodando em paralelo.

**Cancelamento entre unidades, sem rollback.** Uma cascata em andamento termina de forma atômica, e o job acaba num estado "cancelado" limpo. O pipeline de exportação registrava cancelamento como "falhou", e eu não queria o financeiro lendo isso.

**O progresso é derivado dos itens.** Processados, fechados, pulados e o total acumulado são agregações sobre as linhas de item. Não existe contador para dessincronizar.

## Acabando com o N+1

Fechar uma conta roda o motor de billing, e o motor buscava o mesmo plano três vezes por conta. Nas 5.000 contas, ele ainda buscava de novo o mesmo punhado de planos e tabelas de preço, além de uma checagem de duplicidade por conta.

Não mexi no código de billing. O worker monta o motor com decorators de cache read-through que implementam as mesmas interfaces de repositório, com escopo de uma execução, então cada execução enxerga um snapshot de preços consistente. Buscas em lote substituíram as consultas pontuais: uma query para os nomes das contas e uma query com `IN` para as contas já fechadas no período, no lugar de umas 5.000 checagens de duplicidade. Os endpoints de billing ao vivo continuaram com os repositórios sem cache.

A prova veio com contagem de chamadas. Uma fixture em escala de produção, com 5.000 contas de tipos variados, exercita todos os desfechos, e contadores atômicos garantem que as buscas reais sejam iguais ao número de ids distintos e que a checagem de duplicidade rode exatamente uma vez. Contagem é determinística, então o teste não fica instável como ficaria medindo tempo.

## Resultado

- O fechamento devolve um job pendente na hora, qualquer que seja o número de contas.
- O financeiro vê as contagens e um total estimado antes de confirmar, depois o progresso ao vivo, depois um relatório paginado com cada conta fechada ou pulada e o motivo.
- Uma queda ou um recarregamento retoma o job, e rodar o mesmo período de novo pula o que já fechou.
- O N+1 de dados de referência acabou, com prova por contagem de chamadas.
- Construí em junho de 2026 e foi para produção na release de julho de 2026, com uma suíte de integração para a cascata dos distribuidores.

## O que eu levaria adiante

- Numa ação irreversível, desenhe primeiro o caminho de falha. Pular e seguir, mais um cursor de retomada, é o que torna o botão seguro de apertar.
- Um número aproximado e honesto agora vale mais do que um exato que nunca chega. Sinalize a estimativa e entregue o exato quando ele existir.
