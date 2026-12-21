Distributor billing turned EdgeDNS, Starti's DNS-security SaaS for MSPs, into a reseller channel. Some MSP partners wanted to resell it under their own brand, to their own clients, at their own prices, and the platform basically had no idea what a reseller was: accounts were flat, billing knew a single unit, and anything beyond a normal MSP account turned into manual work through our support team. I added distributor accounts with two-level invoices, and every billing mode walks its price tiers through the engine that already billed production. v1 shipped 37 days after the first commit, against an estimate of 8 to 12 weeks with three developers, and the billing screens have had zero support tickets since launch.

Why was a reseller so hard to fit? Because it's a business sitting between us and its customers. We bill the distributor, the distributor bills its accounts, and each side can only see the money it owns. I owned this one end to end, from the discovery with our head of product to the data model, the billing engine, the API and all of the UI. I also got a few things wrong along the way, and fixing them is half of this story.

## The engine it had to stretch was mine

Between December 2025 and February 2026 I had built the billing for normal accounts: the engine that walks incremental price tiers and applies prepaid packages, the invoices, and the screens that explain a bill. That engine is why the reseller work fit in the time it took, and it was also the thing I was most afraid of breaking, because every invoice in production already went through it.

```diagram wide The walk every billing mode reuses: prepaid units first, then each price tier in order (example prices)
<svg viewBox="0 0 720 190">
  <title>From usage to invoice through prepaid units and price tiers</title>
  <edge d="M115 90 H151" packet="1.6"/>
  <edge d="M265 90 H301" packet="1.6" delay="0.4"/>
  <edge d="M415 90 H451" packet="1.6" delay="0.8"/>
  <edge d="M565 90 H601" class="accent" packet="1.6" delay="1.2"/>
  <node x="5" y="40" w="110" h="100" icon="counter" label="300 units" sub="used this cycle" class="c1"/>
  <node x="155" y="40" w="110" h="100" icon="box" label="150 prepaid" sub="covered first" class="c5"/>
  <node x="305" y="40" w="110" h="100" icon="coin" label="50 × $10" sub="tier 1" class="c3"/>
  <node x="455" y="40" w="110" h="100" icon="coin" label="100 × $8" sub="tier 2" class="c3"/>
  <node x="605" y="40" w="110" h="100" icon="invoice" label="$1,300" sub="not $2,800" class="accent"/>
  <step n="1" x="19" y="40" class="c1"/>
  <step n="2" x="169" y="40" class="c5"/>
  <step n="3" x="319" y="40" class="c3"/>
  <step n="4" x="469" y="40" class="c3"/>
  <step n="5" x="619" y="40"/>
  <text x="360" y="178" class="sm mid muted">Every billing mode walks its tiers through this same code.</text>
</svg>
```

## An RFC that didn't stay still

I wrote the RFC on April 10, 2026, with our head of product as the approver. It listed 22 assumptions, each with an owner, a confidence level and the event that would prove it wrong, and it went through three iterations in two weeks. I didn't wait for the third one to start building: the first phase was already in the code on April 16.

A distributor sells in different billing modes, and a hybrid distributor mixes them. It needs quotas to hand out, a white label its accounts inherit, and a way to step into an account to help, with every one of those actions audited. The test plan I put together for QA opens with the sentence that set the bar for the rest: failures here leak money.

The RFC estimated 8 to 12 weeks with three developers. v1 shipped on May 21, 37 days after the first commit.

## Two-level invoices for a reseller channel

We send a distributor one consolidated invoice per period, with one group for its own usage and one group for each mode it resells. The distributor then sends each of its accounts an individual invoice, in that account's own mode, at the prices it set.

```diagram wide Who bills whom: one consolidated invoice up, one invoice per account down
<svg viewBox="0 0 720 372">
  <title>Platform, distributor and accounts, with two invoice levels</title>
  <edge d="M360 70 V122" class="accent" packet="1.8" label="consolidated invoice" lx="456" ly="100"/>
  <node x="250" y="12" w="220" h="58" icon="cloud" label="The platform" sub="us" class="accent"/>
  <group x="40" y="132" w="640" h="104" label="Distributor" icon="company" class="c2"/>
  <node x="70" y="158" w="270" h="60" icon="user" label="Own usage" sub="billed on its own plan" class="c2"/>
  <node x="380" y="158" w="270" h="60" icon="users" label="Resold usage" sub="one group per mode it sells" class="c2"/>
  <edge d="M515 218 L140 290" class="c1" packet="2.2"/>
  <edge d="M515 218 L360 290" class="c1" packet="2.2" delay="0.7"/>
  <edge d="M515 218 L580 290" class="c1" packet="2.2" delay="1.4"/>
  <node x="45" y="294" w="190" h="56" icon="shop" label="Account" sub="mode A" class="c1"/>
  <node x="265" y="294" w="190" h="56" icon="shop" label="Account" sub="mode B" class="c1"/>
  <node x="485" y="294" w="190" h="56" icon="shop" label="Account" sub="mode C" class="c1"/>
  <text x="360" y="368" class="sm mid muted">Each account gets its own invoice, in its own mode, at the distributor's prices.</text>
</svg>
```

On screen, unit counts stay per mode and are never added together, because adding two different units gives a number nobody can explain. Only money crosses modes. Distributors also build their own plan catalog, and every feature carries a flag that says whether it can be resold. A distributor can deny what we allow, and it can never add something we didn't sell to it.

## Five decisions that changed during the build

Honestly, this is the part I like the most.

```diagram wide What the RFC and my first commits said, and what shipped
<svg viewBox="0 0 720 340">
  <title>Five design decisions and what replaced them</title>
  <text x="8" y="20" class="caps muted">Decided</text>
  <text x="400" y="20" class="caps accent">What shipped</text>
  <node x="8" y="34" w="320" h="50" icon="cross" label="Parallel price tables per mode" sub="RFC, April 10" class="bad"/>
  <edge d="M330 59 H396" class="accent"/>
  <node x="400" y="34" w="312" h="50" icon="check" label="One generic tier walk" sub="April 28" class="ok"/>
  <node x="8" y="94" w="320" h="50" icon="cross" label="Polymorphic restriction table" sub="April 24" class="bad"/>
  <edge d="M330 119 H396" class="accent"/>
  <node x="400" y="94" w="312" h="50" icon="check" label="One table for every kind of plan" sub="April 28" class="ok"/>
  <node x="8" y="154" w="320" h="50" icon="cross" label="A new entity for a billing unit" sub="RFC" class="bad"/>
  <edge d="M330 179 H396" class="accent"/>
  <node x="400" y="154" w="312" h="50" icon="check" label="A row the system already had" sub="May 13" class="ok"/>
  <node x="8" y="214" w="320" h="50" icon="cross" label="The platform as root distributor" sub="May 24" class="bad"/>
  <edge d="M330 239 H396" class="accent"/>
  <node x="400" y="214" w="312" h="50" icon="check" label="Removed, the admin role is enough" sub="June 22" class="ok"/>
  <node x="8" y="274" w="320" h="50" icon="cross" label="Real-time request counter" sub="May 27" class="bad"/>
  <edge d="M330 299 H396" class="accent"/>
  <node x="400" y="274" w="312" h="50" icon="check" label="Nightly batch, the CTO's call" sub="June 9" class="ok"/>
</svg>
```

The RFC recommended three parallel sets of price tables, one per mode, so nothing in the existing engine would have to change. I had also written the exit into it: if the parallel structures started costing more than a generic version, switch to the generic one. Two weeks in, they did, and on April 28 every mode started walking its tiers through the same code that already billed in production.

On April 24, in one long session with the coding agent, I added a feature-restriction table that was polymorphic: one table, two nullable plan columns, exactly one of them filled. That was my own idea from discovery ("it's a weak table, we can reuse it"). Four days later, reviewing it, I undid it. It forced nullable foreign keys, lost the native unique constraint, and left an exclusive-or rule for the application to enforce by itself. The same evening I merged every kind of plan into one table with a type column, which turned restrictions back into a single path.

The other two were smaller. The RFC gave one of the billing units its own entity, and on May 13 it became a row the system already had, with a whole drift guard gone with it. For v1.3 I modeled the platform itself as the root distributor, to get rid of the admin-only branches, but the seed broke on fresh databases and the fake root added nothing the admin role didn't already give, so I removed it.

That unification also cost me a bug, and I'm the one who introduced it. Two days later, before any release, I found that the price table list returned every table, so a distributor could read, edit or delete another distributor's prices. I scoped every query by tenant and made a foreign table answer 404 instead of 403, so a distributor can't even learn that the other table exists.

## Forty questions later, I reversed myself again

Using v1 ourselves, plus feedback from stakeholders, came down to five problems: the platform owner wasn't in my model, request limits didn't know billing modes, labels mixed account scope with distributor scope, quota requests arrived over WhatsApp with no audit trail, and admins had to impersonate a distributor just to look at its accounts.

On May 25 I ran a structured design session for v1.3, an interview where the agent goes through the decision tree branch by branch and doesn't let a question close without an answer. The rule I added myself, and the one everything else leans on, is the isolation rule: a distributor never sees the billing or the accounts of another distributor.

My favorite moment was the session contradicting itself. In question 1 I swapped the global request cap for a cap per mode. In question 41 I dropped that too: a limit is always per unit, with an optional override per account, and the total is derived. Two stored limits would have been two sources of truth, and I had spent forty questions building on one of them.

The session also split a hybrid distributor's usage in two, so it can have one deal for what it uses and another for what it resells.

```diagram wide Prepaid units cover the distributor's own usage first; whatever is left of the resold usage walks the resale plan
<svg viewBox="0 0 720 240">
  <title>Hybrid close with 8 prepaid units</title>
  <edge d="M160 104 C196 104 196 52 228 52" class="c5" packet="1.8"/>
  <edge d="M160 136 C196 136 196 184 228 184" class="c5" packet="1.8" delay="0.9"/>
  <edge d="M432 52 H496" class="dash"/>
  <edge d="M432 184 H496" class="c3" packet="1.4"/>
  <node x="8" y="72" w="150" h="96" icon="box" label="8 prepaid" sub="package units" class="c5"/>
  <step n="1" x="196" y="78" class="c5"/>
  <step n="2" x="196" y="160" class="c5"/>
  <node x="230" y="20" w="200" h="64" icon="user" label="Own usage: 5" sub="5 covered, 0 billed" class="c2"/>
  <node x="230" y="152" w="200" h="64" icon="users" label="Resold usage: 10" sub="3 covered, 7 billed" class="c1"/>
  <node x="500" y="20" w="212" h="64" icon="coin" label="Own plan" sub="nothing left to bill" class="c2"/>
  <node x="500" y="152" w="212" h="64" icon="coin" label="Resale plan" sub="7 units walk its tiers" class="c3"/>
</svg>
```

Quota requests moved from WhatsApp into the product, too. An account asks its distributor for more, the distributor approves it in an inbox, and the change goes through the normal update path with an audit entry.

## A counter 2,000 times faster that didn't ship

Enforcing a limit per mode raised the question of counting DNS requests in real time, so I benchmarked two counters: one in the process, flushed in the background, and a synchronous increment on a shared cache for every query. Measured alone, the in-process counter cost 71 nanoseconds per call, and the synchronous one cost 147,597.

```chart Requests per second in a handler simulation, with each way of counting
title: Throughput by counter
unit: req/s
No counter | 10,780,000
In-process counter | 5,360,000 | accent
Synchronous shared cache | 55,500 | bad
```

In a handler simulation, the in-process counter added about 0.1 µs to each request and the synchronous one about 20 µs. Against a production p95 of 150 µs, that's 0.07% and 13%, when the bar was 5%. Our CTO looked at the numbers and chose neither. We already collected usage every night for billing, so the nightly batch got one more job, flagging the clients over their limit, and the resolver didn't need a single change. I liked my counter, and the CTO was right anyway, since a limit checked once a day is enough for a product billed once a month.

## A cascading close that freezes every invoice

Real use found one more bug, a bad one for a billing product: an invoice from months ago showed today's consumption, because the details page recomputed it from the current state on every read. Since June 3, closing a distributor cascades. Its consolidated invoice and the invoice of every active account close together in one transaction, any failure rolls the whole cascade back, and a closed invoice renders from frozen data forever.

The next day I started rebuilding the whole close as a background job that finance can preview, cancel and resume, and the [async invoice close](/projects/async-invoice-close) tells that part.

## How I worked with the agent

I built this with a coding agent, the way I build most things now. I discuss the design with it, I make the call, it writes, and I review and send it back until it's right. The polymorphic table came out of one of those long sessions, and the review a few days later is what undid it. For v1.3 I let the agent interview me instead of writing the design alone, and that interview is where I caught myself contradicting a decision from forty questions earlier.

## Where it is now

v1.3 shipped in July 2026, and the reseller channel has been live in production since October 2026. The billing screens have produced zero support tickets since launch and one minor bug, already fixed. Two things are still open: quota requests don't send notifications yet, and a distributor can't ask the platform itself for more quota from inside the product.

## What I'd keep

- Write the exit into the decision. The price-table exit was in the RFC two weeks before I needed it.
- Reverse early. The polymorphic table lived four days in a branch, where undoing it was cheap.
- Measure the fast option before arguing for it, and let the boring one win when the numbers say so.
- A bill should explain itself. If someone needs support to understand an invoice, the invoice is the bug.
