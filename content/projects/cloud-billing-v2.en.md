Cloud billing on Vituax, Starti's white-label cloud for MSPs, now freezes each month's totals at close, and the server computes every number, so the open month's totals reach the browser as decimal strings it only formats. MSPs (companies that run IT for other companies) resell its VMs to their own clients, and every number on their bill has to survive a conversation with us and another with their client. I built the billing backend and screens, added resource pools at a fixed monthly price, and left one billing engine where there were two. Billing and pools shipped 20 days after the first design session, and a fix run against a production backup changed zero closed invoices.

When I started on this, the new panel had no billing area at all, the backend computed "this month" in two different ways, and a closed invoice still read part of its content live, so an old invoice could change under the MSP's feet.

This was my first task on Vituax, and I drove it from discovery to the October release: the API contract, the billing backend, the billing screens and a backoffice. It started as a few screens and grew into the billing model itself, with resource pools, versioned price tables and one engine behind every invoice.

## I read the code before drawing a screen

There was a prototype already, and the easy path was to wire it up. On August 28 I went through the code the screens would depend on instead, and wrote down 24 findings. The prototype's headline number had no source in the API. Two backend services disagreed on whether "this month" meant what had accrued so far or the projection to month end. A closed invoice kept its prices in a JSON snapshot, float drift included, while its issuer was read live on every render, so an MSP rebrand would have rewritten the issuer on its whole invoice history.

The next day I re-checked my own plan from inside the backend, and 6 of its 24 backend claims were false. A unique index I had planned would block nothing, because MySQL treats NULLs as distinct and half of those columns are always NULL. Putting auth on the payment link would have broken the link customers click in their billing email. And the admin's corrected value had to reach seven places at once, the fiscal note included, or the payment would charge one number while the fiscal note and the PDF stated another.

## Server-side money as decimal strings

The decision everything else hangs on is that the server computes every number and money travels as decimal strings, so the browser only formats. A billing number needs one source, and the moment a component starts adding things up, there are two of them.

The contract stopped guessing, too. The open month returns both totals, accrued and projected, as separate labeled fields, with the date they were computed for. What a decision already cost (charged) and what it will add by month end (estimated) are separate fields as well. On screen the estimate gets a tilde and a muted label, and a test checks that the two are never summed.

```diagram wide Two totals while the month is open, one frozen invoice after it closes, and the server computes every number
<svg viewBox="0 0 720 250">
  <title>From daily usage to a frozen invoice</title>
  <edge d="M112 120 H140" class="c1" packet="1.6"/>
  <edge d="M340 120 H364" class="c3" packet="1.6" delay="0.5"/>
  <edge d="M472 120 H496" class="accent" packet="1.6" delay="1"/>
  <node x="8" y="70" w="104" h="100" icon="chart" label="Daily usage" sub="per VM, per day" class="c1"/>
  <group x="144" y="36" w="196" h="168" label="Open month" icon="refresh" class="c1"/>
  <node x="156" y="58" w="172" h="60" icon="trend" label="Accrued" sub="so far" class="c1"/>
  <node x="156" y="128" w="172" h="60" icon="chart" label="Projected" sub="to month end" class="c1"/>
  <node x="368" y="70" w="104" h="100" icon="calendar" label="Day 1" sub="the month closes" class="c3"/>
  <group x="500" y="36" w="212" h="168" label="Closed invoice" icon="lock" class="accent"/>
  <node x="512" y="58" w="188" h="60" icon="lock" label="Frozen terms" sub="price-table version" class="accent"/>
  <node x="512" y="128" w="188" h="60" icon="invoice" label="Computed total" sub="the amount charged" class="accent"/>
  <step n="1" x="22" y="70" class="c1"/>
  <step n="2" x="382" y="70" class="c3"/>
  <text x="360" y="236" class="sm mid muted">The server sends every amount as a decimal string. The browser only formats it.</text>
</svg>
```

Dates caught me in the design session. My first answer was "convert everything to São Paulo time", until the counter-example: midnight UTC on July 1 shows as 9 PM on June 30 in São Paulo, so a July invoice would print as starting in June. Calendar fields now stay as UTC days, and only real instants, like a payment time, get converted, with the zone on the label.

## My own performance fix under-billed

Before the first deploy I wrote a production risk register with a pre-flight gate and seven incident playbooks. One gate check was parity: bill the same month with the old query and the new one, and compare to the cent. My own handoff had prescribed a performance fix, reading only the month's logs plus the latest row before it, and the gate failed it. The latest row before the month doesn't always mention a VM's extra disk, so one VM lost its disk for the month and came out about 14% under. The obvious SQL for the extra query was wrong as well. Checking that a JSON list isn't empty is a different rule from the code's "the disk sizes add up to more than zero", and that version left the affected VM 19.5% under.

```chart Lower is better: the parity gate caught both wrong queries before they billed anyone
title: Under-billing on the affected VM, by query
unit: %
Two queries, my handoff | 13.9 | bad
Three queries, obvious SQL | 19.5 | bad
Three queries, shipped | 0 | ok
```

The shipped query unpacks the JSON and filters on the disk size itself. I wrote the lesson into the docs: any billing rule rewritten in SQL gets checked against the original code on the edge case.

## Resource pools, designed twice

Pools came from the way the commercial team sells: an MSP commits to a block of CPU, memory and disk at a negotiated monthly price, and its VMs run inside it.

I designed them like a mobile data plan. No VM would belong to a pool, the whole fleet would draw on the ceiling automatically, and whatever went above it would be billed on top. Earlier in that same session I had chosen explicit membership, and I reversed it myself because I wanted the system to manage everything.

That evening I sat down with the stakeholder and threw out the core of it: automatic fill and the eight decisions built on it. Automatic fill had a cost I had underrated. Once the fleet crossed the ceiling, every VM was partly covered and partly billed on the same day, and nobody could answer the question an MSP asks most: what does this VM cost me?

```diagram wide In the first design every VM ended up half covered; in the one that shipped, each VM is covered whole, billed at table price, or refused
<svg viewBox="0 0 720 316">
  <title>Resource pools, first design and shipped design</title>
  <edge d="M178 104 V136" class="warn" packet="1.6"/>
  <edge d="M178 196 V228" class="bad" packet="1.6" delay="0.8"/>
  <edge d="M542 104 V128" class="ok" packet="1.4"/>
  <group x="8" y="20" w="340" h="288" label="First design: data plan" icon="warning" class="warn"/>
  <node x="28" y="48" w="300" h="56" icon="server" label="Whole fleet" sub="no VM belongs to a pool" class="muted"/>
  <node x="28" y="140" w="300" h="56" icon="box" label="Pool ceiling" sub="filled automatically" class="warn"/>
  <node x="28" y="232" w="300" h="56" icon="warning" label="Above the ceiling" sub="every VM part covered, part billed" class="bad"/>
  <group x="372" y="20" w="340" h="288" label="Shipped: explicit pools" icon="check" class="ok"/>
  <node x="392" y="48" w="300" h="56" icon="box" label="Pool: fixed price" sub="a VM joins on create, can move" class="accent"/>
  <node x="392" y="132" w="300" h="48" icon="check" label="VM in the pool" sub="covered whole" class="ok"/>
  <node x="392" y="188" w="300" h="48" icon="server" label="VM outside" sub="billed at table price" class="c1"/>
  <node x="392" y="244" w="300" h="48" icon="cross" label="VM that doesn't fit" sub="refused on create or resize" class="bad"/>
</svg>
```

In the second round a VM joins a pool explicitly when it's created, and the MSP can move it later or leave it out. A VM that doesn't fit is refused, on create and on resize, so each VM is covered whole or not at all. A stopped VM keeps its place, because turning a VM back on should never fail for a commercial reason. A pool never expires, and canceling it ends it at the end of the billing month.

My admission check had a race: it ran before the write transaction, so two VMs created at the same moment could both take the last free space. The next day a teammate who owns VM creation moved it under a row lock inside the create transaction, and he built the pool picker in the create flow from the brief and prototype I wrote. Pools also replaced six global float prices with a versioned price table, managed in a new backoffice.

## A day cost its last size

While checking the pool rules against the code, I read how the engine priced a single day: it billed a VM at the size it ended the day with. Scale up at 00:05, scale down at 23:55, and the whole day costs the small size. It under-charged, anyone could game it, and it hit every MSP, with a pool or without one.

A day is now billed at its sustained peak: for each resource, the highest size that stayed up for at least an hour. A resize undone in minutes costs nothing, and if no size lasts an hour, the day falls back to the end-of-day size. Why an hour? Because an MSP has to be able to explain the rule to its client in one sentence, and I accepted that it leans in the customer's favor.

```diagram wide One real day from a production backup: the old rule billed the size the VM ended the day at, the new one bills the peak that lasted an hour
<svg viewBox="0 0 720 268">
  <title>One VM's day under the last-size rule and the sustained-peak rule</title>
  <line x1="60" y1="164" x2="660" y2="164" class="muted"/>
  <rect x="60" y="114" width="600" height="50" class="fill c1"/>
  <rect x="518" y="38" width="38" height="126" class="fill accent"/>
  <text x="76" y="144" class="sm">8 vCPU, 12 GB for most of the day</text>
  <text x="508" y="56" class="sm end b">12 vCPU, 128 GB for 91 min</text>
  <text x="508" y="74" class="sm end muted">at least 1 hour, so it counts</text>
  <text x="60" y="182" class="sm mid muted">00:00</text>
  <text x="210" y="182" class="sm mid muted">06:00</text>
  <text x="360" y="182" class="sm mid muted">12:00</text>
  <text x="510" y="182" class="sm mid muted">18:00</text>
  <text x="660" y="182" class="sm mid muted">24:00</text>
  <node x="40" y="200" w="310" h="56" icon="cross" label="Old rule: last size" sub="bills 8 vCPU, 12 GB" class="bad"/>
  <node x="370" y="200" w="310" h="56" icon="check" label="New rule: sustained peak" sub="bills 12 vCPU, 128 GB" class="ok"/>
</svg>
```

Before touching the code, I ran the new rule against a production backup. Of all the days where a VM changed size more than once, 2 would have billed differently, and no closed invoice changed. I kept the fix in its own commit, apart from the pool logic, so it would be reviewed as a money fix on its own, and it landed before the pools did.

Billing and pools went out together in the September release, 20 days after the first design session.

## October: one engine

September still left two ways to compute money, the old incremental engine and my new one, and in October I removed the old one. The partner discount is now charged once, at close, on the gross subtotal, and closing a month freezes the totals into real columns that point at the exact price-table version and terms the invoice used.

That work found one more money bug. The day-1 job released a canceled pool's VMs before freezing the month, so the closed month charged the pool and also billed the same VMs by usage. Coverage is now read from history at the instant the month closes.

The stakeholder had one more requirement: the old panel, still in production, could not break. I wrote a backward-compatibility contract with a 14-case contract test, and still broke it. A rename of mine in a related change silently stopped the old panel from saving one overdue setting and broke its overdue modal, and a teammate caught it in staging.

## How I worked with the agent

I built this with a coding agent. The design happened in long interview sessions where the agent walks the decision tree and pushes back, which is where the July-printed-as-June example came up. I decided, the agent wrote, and I reviewed it and sent it back. One research agent made up two facts about the schema, so since then no claim gets into the docs without a file and a line, from an agent or from me.

## What's still open

A closed invoice's amounts are frozen, but its issuer and billed-to party are still read live, so a rebrand still changes the header of an old invoice. The frozen snapshot also keeps money as plain numbers, the one gap in the decimal path from the price table to the screen.

## What I'd keep from this one

- Audit your own plan the day after you write it. Mine was wrong on 6 of its 24 backend claims.
- Put your own fixes through the parity test first. The query that under-billed was the one I had prescribed.
- Let the person who sells the product break the model early. My data-plan pools lasted one day.
- Pick billing rules a customer can repeat in one sentence, and say which way they lean.
