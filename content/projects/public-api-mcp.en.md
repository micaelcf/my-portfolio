Vituax, Starti's white-label cloud, now has a public REST API and an MCP server generated from one route registry. The panel's own routes opt in one by one, so MSPs, their clients and AI agents call 186 operations through the same handlers the panel uses, on the MSP's own domain. Four generic MCP tools reach every one of those operations instead of 186 separate tools. Mapping the routes first found 14 defects, and the 13 that held up on a closer read were fixed before any route went public. The whole thing shipped 16 days after the first design question.

Every MSP on Vituax serves its own client companies on its own branded domain, and until November 2026 the only way into the platform was the panel. An MSP that wanted to create VMs from its own tooling, or pull invoices into its own finance system, had one way to automate it: hand a script a person's login. AI agents had no way in at all.

It's live in production with MSPs, and our commercial team has closed deals because of it. I owned it end to end: the design, the API, the MCP server, OAuth, the edge routing and the settings screens in the panel. The hard part was everything a new door multiplies. A defect a person stumbles on once, a script hits at machine speed, and an AI agent reads text a client wrote, so that text can steer it.

## I asked for the map before the design

I started the design session from a short brief: a public surface, an MCP server that behaves exactly like the API, and proper limits for any MSP or client of an MSP. One question in, I stopped it and asked for a map of every route first. A parser sorted all 366 routes by their guard, and agent readers went through the 221 that a tenant can reach, reading each handler's service to classify it as public, public but sensitive, UI-only or not public.

```chart The map cut 366 routes down to 159 worth exposing; split routes and purpose-built operations made them 186
title: From routes to exposed operations
All routes | 366
A tenant can reach | 221 | c1
Worth exposing | 159 | c5
Exposed operations | 186 | accent
```

The map is where the scary stuff showed up. It found 14 defects that going public would have turned into permanent behavior, a few of them the kind where the right ID gets you another tenant's data. One turned out harmless on a closer read and left the list. The other 13 were the first wave of the build, before any route went public, and since the panel calls the same routes, the panel got the fixes too.

Two of them needed a redesign, because signed-out pages leaned on them: the payment links we e-mail to clients, and the logos on the sign-in page. Signing the links would have broken every unsigned one already in someone's inbox on release day. The cutover between the two is a date, and I didn't want a deploy blocker waiting on someone to set it, so it defaults to December 1, the end of the month the release shipped in. An unpaid invoice issued before that still opens from its old unsigned link.

## One route registry: the panel's routes are the API

The first recommendation on the table was a separate public contract over the same services. I compared three shapes:

| Option                                                   | What it would cost                                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The existing API behind keys, with a central allowlist   | Fastest, and every defect and UI-shaped payload becomes a permanent public contract |
| A separate public contract over the same services        | Best isolation from UI changes, plus a second contract to keep in sync forever      |
| Existing routes opted in one by one, with a typed opt-in | One handler and one validation for the panel, REST and MCP                          |

I picked the third. Why not the clean separate contract? Because two contracts drift, and the parity tests that are supposed to hold them together only prove what they cover. With the opt-in, each exposed route declares, right next to its handler, the permission it needs, its impact, its cost against the rate limit, how it handles retries and its name as an MCP operation. So exposing something gets reviewed in the same diff as the code it exposes, and the OpenAPI document and the MCP catalog come out of the same registry.

The opt-in adds checks and it narrows. It pins a request to the credential's scope and removes the platform's own name from machine responses, so the white label holds there too, and it never changes what an operation does. A CI job diffs the public contract on every change and only reports. My first pick was no lock at all, and I accepted the report after one round of pushback.

```diagram wide The panel, a script and an agent end in the same handler; machine calls pass four checks on the way
<svg viewBox="0 0 720 360">
  <title>One handler behind the panel, REST and MCP</title>
  <edge d="M178 58 H613 V116" class="c1" packet="2.2"/>
  <edge d="M178 155 H214" class="c3" packet="1.6" delay="0.4"/>
  <edge d="M178 263 H214" class="c2" packet="1.6" delay="0.9"/>
  <edge d="M488 228 C504 228 498 168 510 168" class="accent" packet="1.4" delay="1.2"/>
  <edge d="M613 216 V246" class="accent"/>
  <node x="8" y="30" w="170" h="56" icon="user" label="Panel" sub="a person, signed in" class="c1"/>
  <node x="8" y="127" w="170" h="56" icon="terminal" label="Script" sub="API key" class="c3"/>
  <node x="8" y="235" w="170" h="56" icon="robot" label="AI agent" sub="MCP, OAuth or key" class="c2"/>
  <group x="218" y="110" w="270" h="236" label="Machine checks" icon="shield" class="c5"/>
  <node x="234" y="134" w="238" h="42" icon="key" label="Host and credential" class="c5"/>
  <node x="234" y="188" w="238" h="42" icon="plug" label="Access switched on" class="c5"/>
  <node x="234" y="242" w="238" h="42" icon="lock" label="Scope and permission" class="c5"/>
  <node x="234" y="296" w="238" h="42" icon="timer" label="Cost and retry key" class="c5"/>
  <step n="1" x="234" y="134" class="c5"/>
  <step n="2" x="234" y="188" class="c5"/>
  <step n="3" x="234" y="242" class="c5"/>
  <step n="4" x="234" y="296" class="c5"/>
  <node x="514" y="120" w="198" h="96" icon="code" label="Same handler" sub="panel, REST and MCP" class="accent"/>
  <node x="514" y="250" w="198" h="56" icon="eye" label="Audited reply" sub="no platform name" class="accent"/>
</svg>
```

## Four generic MCP tools instead of 186

One MCP tool per operation would have put more than 180 tools into an agent's context before it did anything. I went with four generic tools, the same idea Stripe and Cloudflare use in their MCP servers: `search_operations`, `describe_operation`, `call_operation` and `get_operation`. Search and describe only return what the credential can call, the call validates the input and dispatches in-process to the same route the panel hits, and the last one polls long tasks like creating a VM. The context cost stays flat no matter how many routes we expose later.

```diagram wide An agent finds, reads and calls any operation with four tools, so its context doesn't grow with the API
<svg viewBox="0 0 720 210">
  <title>The four MCP tools in order</title>
  <edge d="M112 90 H136" class="c2" packet="1.8"/>
  <edge d="M262 90 H286" class="c2" packet="1.8" delay="0.4"/>
  <edge d="M412 90 H436" class="c2" packet="1.8" delay="0.8"/>
  <edge d="M562 90 H586" class="accent" packet="1.8" delay="1.2"/>
  <node x="8" y="40" w="104" h="100" icon="robot" label="AI agent" sub="one scope" class="c2"/>
  <node x="140" y="40" w="122" h="100" icon="search" label="Search" sub="search_operations" class="c1"/>
  <node x="290" y="40" w="122" h="100" icon="doc" label="Describe" sub="describe_operation" class="c1"/>
  <node x="440" y="40" w="122" h="100" icon="send" label="Call" sub="call_operation" class="accent"/>
  <node x="590" y="40" w="122" h="100" icon="refresh" label="Follow" sub="get_operation" class="c5"/>
  <step n="1" x="154" y="40" class="c1"/>
  <step n="2" x="304" y="40" class="c1"/>
  <step n="3" x="454" y="40"/>
  <step n="4" x="604" y="40" class="c5"/>
  <text x="201" y="164" class="sm mid muted">only what it can call</text>
  <text x="351" y="164" class="sm mid muted">schema, impact first</text>
  <text x="501" y="164" class="sm mid muted">same route as the panel</text>
  <text x="651" y="164" class="sm mid muted">polls long tasks</text>
  <text x="360" y="198" class="sm mid muted">Four tools in the context, whatever the number of operations.</text>
</svg>
```

The cost I accepted: with one call tool, the agent client's permission prompt can't tell "list VMs" from "delete VM" anymore. That's why every operation's description opens with its impact.

## Keys for scripts, OAuth for agents

Hosted agent clients get OAuth 2.1, because that's how they connect to remote MCP servers. Scripts and CI get API keys, since OAuth alone would push every cron job through a token exchange. Keys belong to the tenant, so an integration survives the person who created it leaving the company. An OAuth token acts for a person and never goes above that person's current role.

Both answer on every tenant host. Sign-in, consent and the docs carry the MSP's brand and never ours, because one platform host for everyone would have shown our name to every client of a white-label MSP.

## The danger was reach

The hardest question was prompt injection. My first answer was a human approval step, where a sensitive action from an agent waits for a person to approve it. Then I asked for one more pass over edge cases, and it found that writing a firewall rule was classed as plain public. Approvals would never have stopped an agent from opening a firewall.

That changed the question. An MSP credential spans every client company, so text written by one client could steer an agent into another client's resources. Take the span away and the worst a client's text can do is touch that same client's own things. So every agent path is bound to exactly one scope, the MSP's own resources or one client company, chosen at consent or key creation and enforced on every call, lists and searches included. REST keys default to one scope too. A key across clients is an admin-only choice that has to be confirmed, and the MCP endpoint refuses that kind of key. The price is one connection per client, so an agent working for 30 clients needs 30 connections.

```diagram wide A credential across clients lets one client's text steer the agent anywhere; one scope keeps the damage inside that client
<svg viewBox="0 0 720 296">
  <title>Spanning clients versus one scope</title>
  <edge d="M178 102 V120" class="warn dash"/>
  <edge d="M178 174 L72 210" class="bad" packet="1.8"/>
  <edge d="M178 174 L178 210" class="bad" packet="1.8" delay="0.6"/>
  <edge d="M178 174 L284 210" class="bad" packet="1.8" delay="1.2"/>
  <edge d="M542 102 V120" class="warn dash"/>
  <edge d="M542 174 L436 210" class="ok" packet="1.8"/>
  <group x="8" y="24" w="340" h="256" label="Spanning clients" icon="warning" class="bad"/>
  <node x="24" y="52" w="308" h="50" icon="doc" label="Text written by client A" sub="read by the agent" class="warn"/>
  <node x="93" y="124" w="170" h="50" icon="robot" label="AI agent" sub="MSP-wide key" class="c2"/>
  <node x="24" y="214" w="96" h="50" label="Client A" class="bad"/>
  <node x="130" y="214" w="96" h="50" label="Client B" class="bad"/>
  <node x="236" y="214" w="96" h="50" label="Client C" class="bad"/>
  <group x="372" y="24" w="340" h="256" label="One scope" icon="shield" class="ok"/>
  <node x="388" y="52" w="308" h="50" icon="doc" label="Text written by client A" sub="read by the agent" class="warn"/>
  <node x="457" y="124" w="170" h="50" icon="robot" label="AI agent" sub="client A only" class="c2"/>
  <node x="388" y="214" w="96" h="50" label="Client A" class="ok"/>
  <node x="494" y="214" w="96" h="50" label="Client B" class="muted"/>
  <node x="600" y="214" w="96" h="50" label="Client C" class="muted"/>
</svg>
```

Approvals survived the pivot as a backstop, and I built them. Two days later, reviewing the consent screen, I asked what "sensitive actions" meant to the person reading that screen, and I couldn't give a clean answer. So I took the level and the whole approval flow out before release. Permissions became read and write, every operation declares impact tags (destructive, costs money, secrets, access), tool results wrap client-written text as untrusted data, and revealing a VM password or opening a console stays off the machine surface entirely.

## What the reviews caught

The worst bug came up during the build. The services underneath ignored the credential's scope, and an empty filter meant no filter, so a key scoped to one client would have listed every client's rows. Now the pipeline rewrites an empty filter to the credential's own scope before the handler runs, tested for each kind of credential.

My screen review caught two more. The API docs were reachable without signing in, so I moved them inside the panel, behind login, and swapped the reference page we had built for an embedded Scalar. Then I noticed every endpoint in that reference had an empty response body, because the framework's type extraction returned nothing on our TypeScript version, so the response schemas now come from a generated file.

After that I skipped the last stage of my own workflow, an adversarial audit, and a teammate's code review found 13 issues. Two VM operations I had exposed only rewrote the database record and never reached the hypervisor, so I removed them. A narrow key allowed to manage keys could rotate a stronger one, so I decided keys never manage keys. The MCP endpoint only spoke the newest version of the spec, which locked out most agent clients, and with no refresh tokens agents had to consent again every hour, so refresh tokens now last seven days. All 13 were fixed before the release.

## How I worked with the agents

I built this with [EF Harness](/projects/ef-harness), the workflow I use with coding agents. An agent interviewed me through the design one question at a time, read-only scouts checked the docs against the code, and builder agents wrote the slices from a contract I approved. I made the calls and reviewed every screen, and that review is where the public docs, the reference page and the approval flow changed.

## Where it is now

It went out in the November 25 release with the [new API](/projects/legacy-api-rewrite) it's built on, next to the old API, which keeps running until it's shut down. It's in production with MSPs, and the commercial team has closed deals because of it. Some things are still open:

- Per-tier rate limits were left to the commercial side, so every tier runs one provisional profile, with a stricter one for trial accounts.
- There is no sandbox, so testing happens in trial accounts, and API usage isn't billed yet.
- The CI diff reports breaking changes and doesn't block them.
- Prompt injection inside one client is an accepted risk, covered by the single scope, the impact tags and the untrusted-text marker.

## What I'd carry to the next API

- Map the routes before designing the surface. The map found 14 defects before any customer script could.
- Ask what a credential can reach before asking what it can do. Cutting reach covered the firewall case that approvals missed.
- Put the opt-in on the route itself, so exposing something is reviewed in the same diff as the code.
- Run the adversarial pass even when every gate is green. The branch was green when a teammate found 13 issues in it.
