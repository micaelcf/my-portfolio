## Context

A Brazilian white-label cloud sells VMs through MSPs, and each MSP serves its own client companies on its own branded domain. The only way in was the panel. An MSP that wanted to automate provisioning or sync invoices with its own tools ended up sharing a human account with a script.

The goal was machine access for every audience at once: MSP automation, client-company automation, and AI agents acting for either, each over REST and MCP, on every tenant's own white-label host.

## The problem

Machine access multiplies whatever is already wrong with an API. A defect a person stumbles on once, a script can hit at machine speed. And an AI agent reads text a client controls, so that text can steer it.

Before designing anything, I wanted the full map. I parsed every route mechanically, 366 of them plus 3 app-shell routes, and classified each one: public, public but sensitive, UI-only, not public, backoffice, internal or anonymous. The map surfaced 14 defects that exposure would have turned into permanent public behavior. Fixing them became the first slice, before any route went public. One of them re-read as intended behavior on a closer look and left the list.

## Key decisions

**One registry, two surfaces.** I compared three shapes for the whole feature:

| Option                                                          | Verdict                                                                                                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Put the existing API behind keys, with a central allowlist      | Rejected. Fastest, and it would publish every defect and every UI-shaped payload as a permanent contract.                   |
| A separate public contract over the same services               | Rejected. Best isolation from UI churn, at the price of a second contract and parity tests that only prove what they cover. |
| Opt existing routes in, one by one, with a typed `expose` macro | Chosen. One handler, one validation, the same behavior for the panel, REST and MCP by construction.                         |

The macro lives on the route it governs, so exposure gets reviewed where the code changes:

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

It only adds things (credential checks, scope, cost, idempotency, the audit actor, metadata). It never reshapes a request or a response per surface. A CI report diffs the public contract on every change.

**Four generic MCP tools.** One tool per route would load up to 159 operations into an agent's context. I went with four: `search_operations`, `describe_operation`, `call_operation` and `get_operation`, the pattern the strongest vendor MCP servers use. Search and describe only return what the credential can actually call, and `call_operation` validates and dispatches in-process to the same route the panel hits. Context cost stays flat no matter how many routes get exposed.

**API keys and OAuth 2.1.** Keys serve scripts and CI. OAuth is how hosted agent clients connect to remote MCP servers. Keys alone would lock those agents out, and OAuth alone would force every cron script through a token exchange. Keys belong to the tenant, so integrations survive staff turnover. OAuth tokens act for a person and never exceed that person's role. The audit log records who acted and through which credential.

**White-label on every host.** The API, the MCP endpoint, the OAuth consent screen and the docs live on every tenant host, branded. One platform host for everyone would have shown the platform's own name to every client of a white-label MSP.

**The rest of the contract.** Tiered, metered rate limits per credential and per tenant. Async outcomes as pollable operations plus Standard Webhooks. Additive-only changes, with a 6- or 12-month deprecation window for anything that breaks. Usage isn't billed in this first release.

## The pivot

The hardest question was prompt injection: how do you stop an agent, steered by text a client wrote, from opening network access without a human in the loop?

My first answer was a human approval step for sensitive actions. Then an edge-case pass reframed the threat. The real danger was reach across clients. An MSP credential spans every client company, so one client's text could steer an agent into acting on another client's resources. Remove that span, and the worst a client's text can do is touch that same client's own things.

So every agent path is bound to exactly one scope: the MSP's own resources, or one client company. The scope is chosen at consent or key creation and enforced on every call, lists and searches included. REST keys default to one scope too. Spanning clients is an explicit, audited admin choice that comes with a warning to keep the key away from AI agents, and a multi-client key presented to the MCP endpoint is refused.

I'd built the approval flow, and I removed it before release. Permissions became read and write. Every exposed operation now declares impact tags (destructive, costs money, secrets, access), MCP descriptions open with them, and tool results mark client-supplied text as untrusted data. Revealing a VM password and opening a console stay off the machine surface entirely.

## Result

- The API side was built in 20 slices with 261 checks. The panel gained settings pages for keys and OAuth apps, the consent screen and internal docs with a Scalar reference, and the edge config learned to serve every tenant host.
- The 14 defects were handled before a single route was exposed, so the panel got the fixes too: the panel, REST and MCP share the same handlers.
- Shipped in the November 2026 release, alongside the new API it's built on.

## What I'd keep

- **Map before you design.** The 366-route table turned "which routes are safe to expose?" from opinion into data, and it caught the defects before any customer script could.
- **Ask what a credential can reach before asking what it can touch.** Reach was the variable that reshaped the whole security model.
- **Generate the second surface from the first.** With one registry, the panel, REST and MCP can't drift apart.
