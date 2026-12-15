## Contexto

Uma cloud white-label brasileira cobra dos MSPs as VMs que os clientes deles usam. O consumo é medido por dia e a fatura fecha no dia 1. Os MSPs, por sua vez, cobram os próprios clientes, às vezes pela própria plataforma.

O motor de faturamento carregava dois anos de regra de dinheiro. O painel novo que estava sendo construído em cima dele não tinha nenhuma tela de faturamento. Minha primeira tarefa foi essa área: a página do ciclo, a lista de faturas e a API por trás delas. Ela acabou virando o próprio modelo de cobrança.

## O problema

Antes de desenhar qualquer tela, conferi as afirmações das quais as telas iam depender. Seis afirmações sobre o backend no plano eram falsas, e o resto do terreno se mexeu junto.

- **Fatura congelada não estava congelada.** O snapshot de uma fatura fechada era um JSON que guardava o erro de float junto com o valor. Emissor, destinatário e preços base continuavam sendo resolvidos ao vivo a cada renderização. Um rebranding de MSP reescrevia o emissor de todo o histórico de faturas dele.
- **O número principal não existia.** O total "deste mês" do protótipo vinha de um campo desatualizado, e dois services do backend discordavam se "este mês" queria dizer o acumulado até hoje ou a projeção até o fim do mês.
- **Dinheiro real e hipotético eram somados.** Uma visão de "impacto das decisões" somava o que foi cobrado de fato com o que teria sido cobrado. O resultado não batia com nada.

## Decisões principais

**Nada é calculado no cliente.** Todo número, série, agregado, ordenação, filtro e página vem do servidor, com dinheiro em string decimal. O navegador formata os valores. Conta, ele nunca faz.

**Devolver os dois totais.** A API entrega o total acumulado e o total projetado em campos separados e rotulados, e a tela nunca precisa adivinhar qual dos dois está mostrando.

**Congelado é congelado.** Quando o mês fecha, emissor, destinatário e preços ficam gravados em colunas de verdade. Fiz o backfill do arquivo histórico com um carimbo de procedência, para que uma fatura antiga diga de onde vieram os valores dela. Mês fechado é intocável.

**Cobrado e estimado moram separados.** O contrato separa `charged` de `estimated`, e a interface também mantém os dois visualmente afastados. Ninguém soma um valor real com um contrafactual sem querer.

## Pools de recursos, desenhados duas vezes

Depois vieram os pools de recursos: o MSP contrata um bloco de vCPU, RAM e disco por um valor mensal negociado, e as VMs dele consomem desse bloco.

Eu tinha desenhado os pools como um plano de dados de celular. O sistema preencheria o pool sozinho, nenhuma VM pertenceria a ele, e o que passasse do teto seria cobrado à parte. No papel, ficou bonito. Aí sentei com o stakeholder e joguei boa parte disso fora.

O preenchimento automático tinha um custo que eu subestimei: quando o consumo passava do teto, toda VM ficava parte coberta e parte cobrada no mesmo dia. Ninguém conseguia responder a única pergunta que um MSP faz, "quanto essa VM me custa?". A segunda rodada fechou 18 decisões e corrigiu 13 pontos do meu primeiro desenho:

- A VM entra num pool de forma explícita, na criação, e o MSP pode trocar depois. Entrar é opcional.
- VM que não cabe é recusada, na criação e no resize. Cada VM fica coberta ou não, inteira.
- O pool pode ser restrito a algumas regiões. Ele não vence. Só termina quando é cancelado, no fim do mês de cobrança.
- Seis preços globais em float deram lugar a uma tabela de preços versionada e só de inclusão, e a termos comerciais versionados por conta, tudo gerenciado num backoffice novo para qualquer MSP.

A fatura se lê como uma cascata, e cada passo de pool só aparece para o MSP que tem pool de fato:

```text
  consumo bruto
- coberto pelo pool
+ preço do pool
+ consumo fora do pool
= total (nunca abaixo do consumo mínimo; o vencedor vem rotulado)
```

## O bug que achei no caminho

Enquanto destrinchava as regras de pool, li como o motor precificava um único dia. Uma VM redimensionada várias vezes no mesmo dia era cobrada pelo último tamanho do dia. Sobe às 00:05, desce às 23:55, e o dia inteiro sai pelo tamanho pequeno. Cobrava a menos, qualquer um podia explorar, e valia para todo MSP, com pool ou sem.

Tirei isso do trabalho de pools, abri um card de bug próprio e entreguei primeiro. Agora o dia é cobrado pelo pico sustentado, e um tamanho só conta depois de ficar no ar por pelo menos 1 hora, então um erro desfeito em minutos não custa nada. Antes de subir, rodei a regra nova contra um backup de produção e confirmei que nenhuma fatura já fechada mudava.

## Resultado

- O faturamento foi entregue em dois repositórios: 10 endpoints mais 4 endpoints de ação, 4 telas, mais de 40 componentes e 524 chaves de i18n em 3 idiomas.
- Foi para produção no release de setembro de 2026, já com pools. O desconto do MSP aplicado sobre o valor bruto veio em outubro.
- O painel antigo continuou funcionando, graças a um contrato de retrocompatibilidade escrito e a um patch pequeno do lado dele.
- Antes do primeiro deploy, escrevi um registro de riscos de produção com um checklist de 10 pontos antes de subir e 7 playbooks de incidente.

## O que eu levaria adiante

- **Confira as afirmações antes das telas.** Cada uma daquelas seis afirmações falsas teria mandado um número errado para um cliente pagante.
- **Deixe quem vende o produto quebrar seu modelo cedo.** Meus pools estilo plano de dados eram elegantes, e não respondiam a única pergunta que o MSP faz.
- **Bug de dinheiro ganha card próprio.** Isolar a correção do pico diário deixou ela ir para produção sozinha e ser revisada exatamente pelo que era.
