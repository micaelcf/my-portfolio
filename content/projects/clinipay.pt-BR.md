## Contexto

Um paciente quer financiar um tratamento na clínica. A recepção não deveria ter que tentar uma financeira de cada vez enquanto o paciente espera.

O CliniPay resolve esse fluxo. A clínica preenche o cadastro do paciente uma vez, o backend consulta 4 financeiras em paralelo e cada resposta aparece ao vivo na tela. Em até 10 segundos o fluxo segue com o que tiver voltado. O paciente compara as ofertas lado a lado e escolhe uma, e um backoffice de operação acompanha as financeiras.

Construí sozinho, das decisões ao CI, em cerca de 30 horas.

## O problema, na prática

Disparar 4 chamadas HTTP é a parte fácil. O difícil é tudo em volta:

- **Qualquer financeira pode falhar.** Ela pode demorar, devolver 500 ou nunca responder, e uma lenta não pode segurar as outras.
- **10 segundos é um limite rígido.** No prazo, a chamada ainda aberta é cortada e aquela financeira aparece como indisponível.
- **Gente clica duas vezes.** Um segundo clique ou um retry de rede não pode criar uma segunda consulta.
- **O status precisa ser ao vivo,** e recarregar a página tem que reconstruir tudo exatamente igual.
- **É dinheiro e dado pessoal.** O arredondamento tem que ser exato, e o CPF do paciente nunca pode vazar numa resposta pública ou numa URL.

## O que eu fiz, e por quê

### Filas no Postgres, jobs na mesma transação

Redis com BullMQ era a escolha óbvia. Fui de pg-boss no Postgres.

O argumento decisivo: os jobs das financeiras nascem **na mesma transação** da consulta. Não existe estado em que a consulta existe e os jobs não, nem o contrário. E é uma peça de infraestrutura a menos para manter. O custo é mais carga no banco e um processo de worker separado, o que é tranquilo nesse volume.

Cada financeira é um job próprio. O `POST` responde `202` na hora, e uma financeira lenta só atrasa a si mesma.

### O prazo também é um job

Um `setTimeout` na API morre junto com o processo. Então o prazo é um job agendado para a criação + 10 s, que sobrevive a restart e a worker lento. As leituras também finalizam uma consulta que já passou do prazo, então uma fila travada não deixa a tela girando para sempre.

O finalizador disputando com um worker atrasado é exatamente o tipo de bug que passa despercebido, então ele tem testes de integração próprios num Postgres real.

### Sem retry dentro dos 10 segundos

Repetir a chamada de uma financeira que falhou gasta o orçamento do fluxo inteiro numa só. Tratei isso como decisão de produto: para quem está na recepção, 10 segundos previsíveis valem mais que uma tentativa extra.

Então não tem retry. Um circuit breaker por financeira para de chamar a que continua falhando, e o backoffice tem um liga/desliga por financeira. O custo aceito é que uma falha pontual aparece como "indisponível".

### Idempotência na porta

Cada envio leva um `Idempotency-Key`, então clique duplo e retry de rede nunca duplicam uma consulta. Cada paciente tem limite de 5 consultas em 24 horas. Duas abas abertas ainda geram duas consultas, e eu aceitei isso.

### Status ao vivo por SSE, com snapshot primeiro

| Opção     | Veredito                                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| **SSE**   | Escolhida. O fluxo só vai do servidor para o navegador, é HTTP comum, reconecta sozinho e passa pelo proxy sem ajuste |
| Polling   | Atrasado ou desperdiçado. Ficou como fallback quando o SSE não passa                                                  |
| WebSocket | Bidirecional sem necessidade, e mais infraestrutura para o mesmo resultado                                            |

Toda conexão começa com o **snapshot completo**. O `LISTEN/NOTIFY` do Postgres só avisa "leia de novo", e uma releitura a cada 2 segundos cobre uma notificação perdida. Se 2 conexões seguidas falham, ou o stream trava atrás de um proxy, a página passa para polling e avisa que a conexão ao vivo está instável. Uma resposta de polling que chega atrasada é descartada, então a página nunca volta para um estado mais antigo.

### Dinheiro em centavos, CPF criptografado

Dinheiro fica em centavos inteiros, e a parcela usa a fórmula Price com arredondamento half-up, tudo num único serviço de precificação.

O CPF é criptografado com AES-256-GCM, e a busca passa por um índice HMAC:

```sql
cpf_hmac        bytea    -- determinístico, para busca
cpf_ciphertext  bytea    -- AES-256-GCM
cpf_key_version smallint
```

Respostas públicas não levam CPF nem outro dado pessoal, e a URL da consulta é um link de capacidade sem nada pessoal nela.

### Uma API, sem SSR

O frontend só fala com a API, por um client Eden tipado, sem renderização no servidor. Isso mantém um contrato só, pronto para um app nativo. O custo é a primeira pintura esperar o JavaScript.

## Como eu construí

Construí com um agente de IA usando o [EF Harness](https://github.com/micaelcf/ef-harness), meu plugin para desenvolvimento guiado por spec com agentes.

| Quem decidiu                                | Decisões |
| ------------------------------------------- | -------- |
| Eu                                          | 47       |
| Eu pedi, o agente desenhou                  | 13       |
| O agente recomendou, eu aceitei             | 18       |
| O agente, na implementação e nas auditorias | 17       |

A stack, o escopo, as regras de negócio, pg-boss no lugar de Redis e os circuit breakers foram decisões minhas. O discovery gerou 247 checks com prova nomeada. Depois rodaram 3 auditorias adversariais: FAIL, FAIL, PASS. As reprovadas pegaram vazamento de dados e um servidor de dev exposto na rede.

## Resultado

- **274 testes unitários e de integração** num Postgres real, sem factories, mais **81 testes E2E** no navegador.
- Os testes miram o que quebra: dígito verificador do CPF, centavos da Price, financeira que nunca responde, o finalizador disputando com um worker atrasado, 2 escolhas de oferta simultâneas, SSE bloqueado caindo para polling.
- CI no GitHub Actions com 4 checks obrigatórios, incluindo a suíte E2E completa contra a mesma stack que o `bun run up` sobe.
- Um comando sobe Postgres, Caddy com HTTPS local, migrations, o app e o worker.

Duas coisas que eu digo às claras. As financeiras são simuladas atrás de uma interface de adapter, então uma integração real só troca o adapter. E o breaker de uma das financeiras simuladas abre em cerca de 7% das janelas normais, o que pede um ajuste de limite. Ainda não tem deploy público.

## O que eu levaria adiante

- Quando um job tem que existir se e somente se uma linha existe, coloque a fila no mesmo banco.
- Limite de tempo é decisão de produto. "Sem retry" foi pensando em quem espera na recepção.
- Mande o snapshot primeiro e trate notificação como dica. Reconexão e reload deixam de ser casos especiais.
