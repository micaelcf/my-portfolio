## Context

A Brazilian white-label cloud sells virtual machines through MSPs, under each partner's own brand. Everything in its panel, from creating a VM to closing the monthly invoice, ran on one Node.js API that had been growing for two years.

Every new feature had to go through that API. So the first question I took on was the one the team kept asking out loud: is this backend old and chaotic, and is it worth rewriting?

## The problem

I audited it before forming an opinion. The code itself held up well: consistent layers, strict TypeScript, validation at every edge. The pain lived in the runtime.

- 374 HTTP endpoints in 60 routers, organized by technical layer, so one billing change touched five folders.
- 17 scheduled jobs running inside the HTTP process, with no lock and no queue. With two replicas, the day-1 invoice run would happen twice, so the API was pinned to a single instance.
- Prices and amounts stored as floats.
- 204 test files that mocked the ORM. They proved the code called the mock, and they'd all break the day the ORM changed.
- Two parallel identity stacks, one for staff and one for tenants. Every auth fix had to be written twice.
- A runtime past its end of life, no structured logs, and a health check that never touched the database.

## Three paths

I put three options in front of the team, each with its own pre-mortem.

| Path                                       | Time to value          | Pre-mortem                                                         |
| ------------------------------------------ | ---------------------- | ------------------------------------------------------------------ |
| A. Modernize in place                      | Weeks                  | "A year later it's still the old framework, with patches."         |
| B. Full rewrite, one cutover date          | Quarters               | "18 months in, billing still hasn't moved and we run two systems." |
| C. Strangler: a new API beside the old one | Weeks for the platform | "The legacy never died because nobody set a date."                 |

A was the safest, and it kept the god classes and the duplicated auth. B could fix everything if it ever finished, and a billing engine full of subtle invariants is exactly where big rewrites stall.

I chose C, plus the cheap hardening from A on the legacy side, because the old API would keep serving traffic for months either way.

## Key decisions

**Coexist on one database.** The new API serves `/api/v2`, the legacy keeps `/api/v1`, both on the same MySQL. Domains move one at a time, ordered by value and risk, with billing last. The legacy ORM owned the schema at first. Once the new side described every table, I moved schema ownership to it, with expand-only migrations for as long as the old API runs.

**Tests first, against a real database.** I read the legacy mocked tests as specifications and never copied them. Every ported behavior got its test first, against real MySQL, with test doubles only for outside systems. A permanent test fails if any legacy route is left unmapped: ported, merged, or removed with a written reason.

**One identity table.** Staff and tenant users became a single `identity` table with a kind and a role. Existing password hashes are verified as they are, so nobody had to reset a password when the login moved.

**Every job has exactly one owner.** The 17 crons became queue jobs with idempotent ids. Which ones run is database state, switched from a backoffice page. A job goes live on the new API in the same release its flag goes off on the old one, so no invoice ever runs twice.

**Money is decimal, time is injected.** Amounts go through a `Money` value object proven by property tests (splits and waterfalls always add up to the total). Billing reads time from an injected clock and never from the system directly.

**The stack, with the tradeoffs written down.** Bun, Elysia, Drizzle, better-auth and BullMQ on Dragonfly. I weighed Elysia against Hono: Elysia gives end-to-end types and route schemas that generate the OpenAPI document, while Hono has the bigger community and runs everywhere. I kept business rules in plain modules, so the framework only touches the edge and stays replaceable. For server-to-client push I picked SSE over Socket.IO and kept WebSocket for the two features that truly need both directions: the terminal and the VM console.

Along the way I closed several legacy exposure paths and removed 32 routes that nothing called.

## How it got built

AI coding agents worked in parallel, one per domain, each against a parity file that maps legacy behavior to the new module. I made the calls they couldn't: coexistence over a cutover, the stack, Dragonfly, folding the separate e-mail service into the API, which routes to delete, and where performance work was worth it.

The result is 54 modules grouped into 10 business contexts. In the November 2026 release that shipped it, I authored 722 of the 869 commits on the new codebase.

## Result

Measured on one machine with synthetic data, same database and same rows on both sides, median of 3 runs:

| Metric                                         | Legacy    | New API             |
| ---------------------------------------------- | --------- | ------------------- |
| Public-read throughput, 32 clients, warm cache | 845 req/s | 4,322 req/s (5.1×)  |
| Authenticated list, p50 latency                | 4.48 ms   | 2.17 ms (52% lower) |
| Boot to first response                         | 1,129 ms  | 544 ms              |
| Memory after load                              | 390 MB    | 283 MB              |
| Env vars required to boot                      | 86        | 8                   |
| Dependencies (prod + dev)                      | 63        | 24                  |
| Test files mocking the ORM                     | 204       | 0                   |

> [!NOTE]
> The 5.1× comes from a cache. With the cache off, public-read throughput is a tie, and so is throughput on the authenticated list (692 vs 683 req/s). Speed was a bonus here. The case for migrating was money you can trust and the freedom to change billing without fear.

The new API shipped in the November 2026 release. The legacy API is deprecated and only gets bug fixes while the remaining domains move over.

## What I'd keep

- **Audit before you rewrite.** Ours put the real pain on jobs, money and tests, and that set the order of the whole migration.
- **Real-database tests make a billing migration possible.** With mocks, I'd have ported the bugs with full confidence.
- **A strangler needs a kill date and a test that refuses unmapped routes.** Without both, you maintain two systems forever.
