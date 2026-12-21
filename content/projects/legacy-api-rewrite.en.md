Vituax, Starti's white-label cloud, sells virtual machines through MSPs, and almost everything in its panel ran through one two-year-old Node.js API of 374 routes that could only run as a single instance. I rebuilt it as a new API running beside the legacy one on the same MySQL database, with a test that fails on any legacy route left unmapped and exactly one owner for each of the 17 scheduled jobs. It went to production with MSPs 36 days after its first commit. In a single-machine benchmark, public reads went from 845 requests per second on the legacy API to 4,322 on the new one with a warm cache, about 5×, and with the cache off the two tie.

Each MSP (a managed service provider, the IT company that runs infrastructure for its clients) sells those VMs under its own brand. Almost everything in the panel, from creating a VM to closing the monthly invoice, went through one Node.js API that had been growing for two years, plus a small e-mail service. That API could only run as a single instance, because its 17 scheduled jobs lived inside the HTTP process with no lock, and a second replica would have sent every MSP its day-1 invoice twice.

The team kept asking whether this backend was old and chaotic, and whether a rewrite was worth it. I owned the answer and everything after it: the audit, the migration plan, the architecture and the new API, which went to production with MSPs in the November 2026 release, 36 days after its first commit. A teammate did QA and code review and put the release together. Our commercial team has closed deals because of it since then, and for a backend rewrite that is the result I care about the most.

## Calling it bad code aims at the wrong target

I audited it before having an opinion: three audits in parallel with coding agents (surface and runtime, code quality, platform and security), plus a count-only pass over a production dump. The code held up better than its reputation, with consistent layers, strict TypeScript, validation on almost every input and money math already done in decimals. The pain was somewhere else:

- The code was organized by technical layer, so one billing change opened five folders.
- The 17 crons ran in the HTTP process with no lock and no queue, which pinned the API to one instance.
- About 150 of the 430 test files mocked Prisma, the ORM, or the models on top of it. They proved the code called the mock, and they would all break the day the ORM changed.
- Staff and tenant users had two parallel identity stacks, so every auth fix was written twice.

My verdict was "partly", and I wrote down that almost all of it could be fixed in place. So why rewrite at all? Because every feature on the roadmap went through billing and identity, and with mocked tests nobody could touch billing without being afraid of the next invoice.

## Three paths, each with its own pre-mortem

| Path                              | Time to value                 | Pre-mortem                                                         |
| --------------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| A. Modernize in place             | Weeks                         | "A year later it's still the old framework, with patches."         |
| B. Full rewrite, one cutover date | Quarters with nothing shipped | "18 months in, billing still hasn't moved and we run two systems." |
| C. A new API beside the old one   | Weeks for the platform        | "The legacy never died because nobody set a date."                 |

A was the safest, and it kept the god classes (one service mixed accounting, CSV export and PDF drawing) and the duplicated auth. B could fix everything if it ever finished, and a billing engine full of subtle rules is exactly where big rewrites stall. I decided on C, and the CTO and the CPO signed off. I also recommended cheap hardening on the legacy side, since it would keep serving traffic for months. Honestly, only the channel the hypervisor workers use got some of it, from a teammate, and the rest is still on the list.

## Strangler fig: two APIs on one database

The new API went live beside the legacy one, on the same MySQL. The edge proxy sends the new path prefix to the new API and everything else to the legacy one. The new panel talks only to the new API, while the old front and the hypervisor workers (the agents on each host that pick up VM tasks) stay on the legacy API. The new side is three processes from the same code: the API, a worker that runs jobs and a scheduler that only enqueues them.

```diagram wide The new API runs beside the legacy one on the same MySQL, and the edge proxy decides who answers each request
<svg viewBox="0 0 720 440">
  <title>Two APIs behind one edge proxy, sharing one database</title>
  <edge d="M125 68 L230 102" class="accent" packet="1.8"/>
  <edge d="M360 68 V102" class="c4"/>
  <edge d="M600 68 L490 102" class="c3" packet="2.2" delay="0.6"/>
  <edge d="M300 154 L230 194" class="accent" packet="1.8" delay="0.9" label="new prefix" lx="232" ly="170"/>
  <edge d="M420 154 L585 194" class="c4" packet="2.2" delay="1.4" label="everything else" lx="534" ly="170"/>
  <edge d="M120 320 V354" class="c5"/>
  <edge d="M340 320 V354" class="c1"/>
  <edge d="M585 320 V385 H482" class="c1"/>
  <node x="20" y="12" w="210" h="56" icon="browser" label="New panel" sub="MSPs, new front" class="c2"/>
  <node x="255" y="12" w="210" h="56" icon="browser" label="Old front" sub="still on legacy" class="c4"/>
  <node x="490" y="12" w="220" h="56" icon="server" label="Hypervisor workers" sub="pick up VM tasks" class="c3"/>
  <node x="160" y="104" w="400" h="50" icon="router" label="Edge proxy" sub="routes by path prefix" class="muted"/>
  <group x="20" y="196" w="420" h="124" label="New API" icon="code" class="accent"/>
  <node x="35" y="222" w="125" h="84" icon="server" label="api" sub="HTTP, SSE, WS" class="accent"/>
  <node x="170" y="222" w="125" h="84" icon="process" label="worker" sub="runs the jobs" class="accent"/>
  <node x="305" y="222" w="125" h="84" icon="clock" label="scheduler" sub="only enqueues" class="accent"/>
  <group x="465" y="196" w="240" h="124" label="Legacy API" icon="server" class="c4"/>
  <node x="480" y="222" w="210" h="84" icon="server" label="Node.js API" sub="old front + workers" class="c4"/>
  <node x="20" y="356" w="200" h="60" icon="layers" label="Dragonfly" sub="queues, sessions, push" class="c5"/>
  <node x="250" y="356" w="230" h="60" icon="database" label="MySQL" sub="shared by both APIs" class="c1"/>
</svg>
```

The audit proposed Valkey for the queues and sessions. I picked Dragonfly, a Redis-compatible store, and it charged me the same day: BullMQ's Lua scripts touch keys they don't declare, which Dragonfly only allows under a global lock. A hashtag in the queue name and Dragonfly's emulated cluster mode fixed it.

Two ORMs on one database need a rule for who changes the schema, and that rule changed twice. Prisma, on the legacy side, owned all of it at first, then ownership was split table by table, and on November 3 I moved the whole database to the new side, with expand-only migrations while the legacy API runs. Identity went into one table, with a kind and a role for staff, MSP and end-company users. The new API verifies the existing password hashes as they are, so nobody had to reset a password.

## Route parity: a test that refuses to forget a route

My audit proposed moving one domain at a time, with billing last. That's not what happened. With coding agents working in parallel, one per domain, every domain was ported in waves within days, the billing engine on the first day as pure modules with no HTTP and no database, and the new panel moved to the new API as a whole.

The tests are what made that speed safe. Every ported behavior got its test first, against a real MySQL, and I read the legacy mocked tests as specifications and never copied them. Test doubles exist only for outside systems. Money goes through a value object that mirrors the legacy decimal rules, with property tests proving that a split always adds up to the total, and billing reads time from an injected clock.

```diagram wide Every legacy route ends up ported, merged or removed with a reason, and a permanent test fails on any route left out
<svg viewBox="0 0 720 270">
  <title>374 legacy routes mapped through parity files, checked by a coverage test</title>
  <edge d="M160 130 L233 76" class="c4" packet="2"/>
  <edge d="M160 130 L233 136" class="c4" packet="2" delay="0.5"/>
  <edge d="M160 130 L233 218" class="c4" packet="2" delay="1"/>
  <edge d="M455 76 L533 130" class="accent"/>
  <edge d="M455 136 L533 130" class="accent"/>
  <edge d="M455 218 L533 130" class="accent"/>
  <node x="10" y="80" w="150" h="100" icon="list" label="374 routes" sub="legacy API" class="c4"/>
  <group x="215" y="26" w="260" h="152" label="Parity files" icon="doc" class="c5"/>
  <node x="235" y="51" w="220" h="50" icon="check" label="Ported" sub="test first, real MySQL" class="ok"/>
  <node x="235" y="111" w="220" h="50" icon="merge" label="Merged" sub="folded into another route" class="c5"/>
  <node x="235" y="193" w="220" h="50" icon="trash" label="Removed" sub="about 30, no caller" class="warn"/>
  <node x="535" y="80" w="175" h="100" icon="test" label="Coverage test" sub="fails on a missing route" class="accent"/>
  <text x="360" y="264" class="sm mid muted">A removal needs a written reason before the test accepts it.</text>
</svg>
```

Each module keeps a parity file that maps legacy behavior to the new code, and a coverage test fails if any of the 374 legacy routes is missing from a parity file or from the removal list. About 30 routes went away because nothing called them, each checked against every client repository we knew of, with the product owner's approval. I got two of those wrong: two region routes I removed as unused came back a few weeks later, when a feature needed them. Porting by test also turned up legacy bugs, like a delete-invoice route that read the wrong parameter and never worked.

## Every job has exactly one owner

The scheduler only enqueues, and the workers run each job with an idempotent id and retries with backoff, so the tax invoice job for October can be enqueued twice and still run once. Jobs chain instead of guessing a time offset. Of the 17 legacy crons, 15 became queue jobs and 2 were deleted, because an expiry check or an event made them pointless.

Switching a job on was an environment variable at first, and five days later I replaced it with a table and a backoffice page, so it applies at once without a deploy. A job goes live on the new API only after its flag is off on the legacy one, and the page shows that flag before you confirm. When a job misses its run, the alert goes to the admins inside the product, never by e-mail, so a broken mail queue still raises one.

```diagram wide A job moves only after the legacy cron is off; then the scheduler enqueues, the workers run, and a chain replaces timed offsets
<svg viewBox="0 0 720 330">
  <title>Moving a cron to the new API, and the month-opening chain</title>
  <edge d="M124 62 H147" packet="1.6"/>
  <edge d="M273 62 H296" packet="1.6" delay="0.4"/>
  <edge d="M422 62 H445" packet="1.6" delay="0.8"/>
  <edge d="M571 62 H594" class="accent" packet="1.6" delay="1.2"/>
  <edge d="M650 214 V116" class="warn dash"/>
  <node x="0" y="12" w="124" h="100" icon="cross" label="Legacy off" sub="old cron stops" class="c4"/>
  <node x="149" y="12" w="124" h="100" icon="settings" label="Switch on" sub="backoffice page" class="c2"/>
  <node x="298" y="12" w="124" h="100" icon="clock" label="Scheduler" sub="only enqueues" class="c3"/>
  <node x="447" y="12" w="124" h="100" icon="layers" label="Queue" sub="idempotent id" class="c5"/>
  <node x="596" y="12" w="124" h="100" icon="process" label="Workers" sub="retry with backoff" class="accent"/>
  <step n="1" x="14" y="12" class="c4"/>
  <step n="2" x="163" y="12" class="c2"/>
  <step n="3" x="312" y="12" class="c3"/>
  <step n="4" x="461" y="12" class="c5"/>
  <step n="5" x="610" y="12"/>
  <text x="0" y="162" class="caps muted">A chain instead of timed offsets</text>
  <edge d="M210 240 C236 240 236 206 258 206" class="c1" packet="1.8"/>
  <edge d="M210 252 C236 252 236 286 258 286" class="c1" packet="1.8" delay="0.9"/>
  <node x="0" y="216" w="210" h="60" icon="invoice" label="Open invoices" sub="day 1, 00:00 UTC" class="c1"/>
  <node x="260" y="176" w="210" h="60" icon="doc" label="Tax invoices" sub="right after" class="c1"/>
  <node x="260" y="256" w="210" h="60" icon="bell" label="Reminders" sub="same day, 06:00 UTC" class="c1"/>
  <node x="520" y="216" w="200" h="60" icon="eye" label="Watchdog" sub="missed run: alert" class="warn"/>
</svg>
```

## The new API was slower at first

I benchmarked both APIs on one machine with synthetic data, the same database and the same rows on each side, median of 3 runs. Before any performance work the new API served the authenticated list at 467 requests per second against the legacy's 683, so Bun and a new framework bought nothing by themselves. I picked the changes worth making: sessions read from Dragonfly instead of MySQL on every request, prepared statements with the page and the count in parallel, decimal columns passed through instead of converted twice, and an in-process cache for the public catalog with a 60-second TTL, emptied in every instance on each write.

```chart Before its performance work the new API was slower than the legacy; the big jump on the public read comes from the cache
title: Throughput, single-machine benchmark
unit: req/s
Public read, legacy | 845
Public read, new, first version | 829
Public read, new, warm cache | 4,322 | accent
Authenticated list, legacy | 683
Authenticated list, new, first version | 467 | bad
Authenticated list, new, tuned | 692 | accent
```

With a warm cache the public read went to 4,322 requests per second, about 5 times the legacy. With the cache off it's a tie, and the authenticated list ties too, although its p50 latency dropped from 4.48 to 2.17 ms. Boot to the first response went from 1,129 to 544 ms. So the 5× is a cache, and I count speed as a bonus I had to work for. The reason to migrate was billing we can test against a real database.

## How I worked with the agents

The audit ran as three agent audits in parallel, and the port ran in waves, one agent per domain against its parity file. I made the calls they couldn't: coexistence on one database, the stack, Dragonfly over the audit's own Valkey, folding the e-mail service into the API, dropping the test factories, which routes to delete and where performance work was worth it. Then I reviewed what came back, integrated it, and sent back what wasn't right.

## Where it is now

The new API has been in production with MSPs since the November 25, 2026 release, and the new panel runs entirely on it. The [public API and MCP server](/projects/public-api-mcp) went out in the same release, built on top of it. Bun also charged its fee: in the first hotfix release a teammate found that Bun's DNS resolver returns each piece of a TXT record as a record of its own, so a 2048-bit DKIM key never matched.

Some things are still open:

- Billing is proven by tests and scenarios against a real database, but the shadow run I wanted, the new billing beside production invoices for one or two cycles, was not part of that release.
- A person created on the legacy side reaches the new API only when an identity sync script runs, by hand.
- The legacy API still serves the old front and the hypervisor workers, and the workers don't have a date to move yet. Path C's pre-mortem was exactly this, so at least I know which failure I'm watching.

## What I'd carry to the next rewrite

- Audit before arguing. Ours moved the discussion from "the code is bad" to jobs, identity and tests, which is where the risk was.
- Port by tests against a real database. With the mocked tests, I'd have ported the bugs with full confidence.
- Make forgetting a route impossible. The coverage test is the only reason I can say nothing was left behind.
- Set the kill date for every consumer, workers included, in the same decision that starts the rewrite.
