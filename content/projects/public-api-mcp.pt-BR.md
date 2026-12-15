## Contexto

Uma cloud white-label brasileira vende VMs por meio de MSPs, e cada MSP atende as próprias empresas clientes no próprio domínio, com a própria marca. A única porta de entrada era o painel. O MSP que queria automatizar provisionamento ou sincronizar faturas com as ferramentas dele acabava dividindo uma conta humana com um script.

O objetivo era acesso por máquina para todo mundo de uma vez: automação do MSP, automação da empresa cliente e agentes de IA agindo por qualquer um dos dois, cada um por REST e por MCP, no host white-label de cada tenant.

## O problema

Acesso por máquina multiplica tudo o que já está errado numa API. Um defeito que uma pessoa encontra uma vez, um script consegue bater na velocidade da máquina. E um agente de IA lê texto que o cliente controla, então esse texto pode guiar o agente.

Antes de desenhar qualquer coisa, eu quis o mapa completo. Li todas as rotas de forma mecânica, 366 mais 3 rotas de app shell, e classifiquei cada uma: pública, pública mas sensível, só da interface, não pública, backoffice, interna ou anônima. O mapa revelou 14 defeitos que a exposição transformaria em comportamento público permanente. Corrigir esses defeitos virou a primeira fatia, antes de qualquer rota ficar pública. Um deles, relido com calma, era comportamento esperado e saiu da lista.

## Decisões principais

**Um registro, duas superfícies.** Comparei três formatos para a feature inteira:

| Opção                                                                | Veredito                                                                                                                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colocar a API atual atrás de chaves, com uma allowlist central       | Descartada. A mais rápida, e publicaria cada defeito e cada payload com formato de tela como contrato permanente.                                 |
| Um contrato público separado sobre os mesmos services                | Descartada. O melhor isolamento contra mudanças da interface, ao custo de um segundo contrato e de testes de paridade que só provam o que cobrem. |
| Liberar as rotas existentes uma a uma, com uma macro `expose` tipada | Escolhida. Um handler, uma validação, o mesmo comportamento no painel, no REST e no MCP por construção.                                           |

A macro fica na própria rota que ela governa, então a exposição é revisada onde o código muda:

```ts
.put('/:id/mark-as-paid', {
	params: idParams,
	expose: {
		permission: 'invoices:write',
		impact: ['costs-money'],
		target: byParam('id', invoiceTarget),
		cost: 5,
		idempotency: 'natural',
		mcp: { name: 'mark_invoice_paid', title: "Mark a client's invoice paid" }
	}
}, handler)
```

Ela só acrescenta (checagem de credencial, escopo, custo, idempotência, o autor na auditoria, metadados). Nunca muda o formato de uma requisição ou resposta conforme a superfície. Um relatório no CI mostra a diferença do contrato público a cada mudança.

**Quatro tools MCP genéricas.** Uma tool por rota colocaria até 159 operações no contexto do agente. Fiquei com quatro: `search_operations`, `describe_operation`, `call_operation` e `get_operation`, o padrão dos servidores MCP mais fortes do mercado. A busca e a descrição só devolvem o que a credencial pode chamar de fato, e a `call_operation` valida e despacha dentro do processo para a mesma rota que o painel usa. O custo de contexto fica estável, não importa quantas rotas sejam expostas.

**Chaves de API e OAuth 2.1.** Chave serve para script e CI. OAuth é como os clientes de agente hospedados se conectam a servidores MCP remotos. Só chave deixaria esses agentes de fora, e só OAuth obrigaria todo script de cron a fazer troca de token. A chave pertence ao tenant, então a integração sobrevive à troca de equipe. O token OAuth age por uma pessoa e nunca passa do papel dela. O log de auditoria registra quem agiu e por qual credencial.

**White-label em todo host.** A API, o endpoint MCP, a tela de consentimento OAuth e a documentação ficam em todo host de tenant, com a marca dele. Um host único da plataforma mostraria o nome da própria plataforma para todo cliente de um MSP white-label.

**O resto do contrato.** Rate limit em camadas, por plano e medido, por credencial e por tenant. Resultados assíncronos como operações consultáveis, mais Standard Webhooks. Mudanças só aditivas, com janela de depreciação de 6 ou 12 meses para o que quebrar. O uso não é cobrado nesta primeira versão.

## A virada

A pergunta mais difícil foi prompt injection: como impedir que um agente, guiado por um texto escrito pelo cliente, abra acesso de rede sem um humano no meio?

Minha primeira resposta foi uma etapa de aprovação humana para ações sensíveis. Aí uma rodada de casos de borda reenquadrou a ameaça. O perigo de verdade era o alcance entre clientes. Uma credencial de MSP enxerga todas as empresas clientes, então o texto de um cliente podia levar o agente a agir nos recursos de outro. Tirando esse alcance, o pior que o texto de um cliente consegue fazer é mexer nas coisas desse mesmo cliente.

Então todo caminho de agente fica preso a exatamente um escopo: os recursos do próprio MSP ou uma empresa cliente. O escopo é escolhido no consentimento ou na criação da chave e aplicado em toda chamada, listas e buscas incluídas. Chaves REST também nascem com um escopo só. Abranger vários clientes é uma escolha explícita e auditada do admin, que vem com o aviso para não entregar essa chave a um agente de IA, e uma chave multicliente apresentada ao endpoint MCP é recusada.

Eu tinha construído o fluxo de aprovação, e tirei antes do release. As permissões viraram leitura e escrita. Toda operação exposta agora declara tags de impacto (destrutiva, gera custo, segredos, acesso), as descrições MCP começam por elas, e os resultados das tools marcam o texto vindo do cliente como dado não confiável. Revelar senha de VM e abrir console continuam fora da superfície de máquina.

## Resultado

- O lado da API foi construído em 20 fatias com 261 checks. O painel ganhou as telas de chaves e apps OAuth, a tela de consentimento e a documentação interna com referência no Scalar, e a configuração de borda passou a atender todo host de tenant.
- Os 14 defeitos foram tratados antes de qualquer rota ser exposta, e o painel ganhou as correções junto: painel, REST e MCP usam os mesmos handlers.
- Foi para produção no release de novembro de 2026, junto com a API nova sobre a qual foi construído.

## O que eu levaria adiante

- **Mapeie antes de desenhar.** A tabela das 366 rotas transformou "quais rotas dá para expor?" de opinião em dado, e pegou os defeitos antes de qualquer script de cliente.
- **Pergunte o que uma credencial alcança antes de perguntar no que ela mexe.** O alcance foi a variável que redesenhou todo o modelo de segurança.
- **Gere a segunda superfície a partir da primeira.** Com um registro só, painel, REST e MCP não têm como se distanciar.
