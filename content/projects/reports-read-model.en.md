## Context

The product is a DNS-security SaaS sold through MSPs, and it logs every DNS query a customer's devices make. MSPs use that data to prove their value to each client: threats blocked, traffic, who's doing what.

I drove the reporting overhaul. Reports went from manual, CSV-only exports to scheduled, templated reports in CSV and PDF, delivered by email. Three flagship reports shipped in the first version: real-time threats, an executive summary and per-user activity. None of that matters if the dashboards behind them fall over on real data, so that's where I started.

## The problem

The report reads and the log listing hit the raw query log directly. On a dev dataset they felt fine. The open question was what they'd do at production scale, so I built a load test to find out.

- **1.5 billion rows** across 4 synthetic clients of one account, over 30 days. The biggest client carried 637 million rows.
- **Generated inside the database**, with `INSERT … SELECT FROM numbers()`, at about 1.2 million rows per second. The existing client-side tools would have needed around 8 hours and emitted constant strings that compress far better than real traffic.
- **Realistic shape.** Zipfian domains (65% from a popular pool, the rest a long tail of random subdomains), business-hours diurnal traffic with a weekend dip, users and devices weighted by each client's real size, blocks correlated with their block method.
- **Production limits.** The same 10 GB per-query memory cap and the same 60 s interactive budget.

The verdict was decisive. The log listing ran out of memory on any window wider than about one day. Even the smallest client failed on a 30-day window, so this wasn't a one-giant-tenant edge case.

## The culprit

The listing query looked harmless:

```sql
SELECT *, count() OVER () AS total
FROM dns_logs
WHERE client_id = ? AND timestamp BETWEEN ? AND ?
ORDER BY timestamp DESC
LIMIT 50
```

`count() OVER ()` has no partition, so the engine buffers every matching row, about 28 columns each, to stamp a total onto 50 of them. The `LIMIT` can't push down past the window. On the 637M-row client it asked for 9.32 GiB and died at the cap.

Raising the cap only moves the cliff: the full materialization is around 90 GiB, more than the whole machine. A plain `count(*)` over the same rows took 104 ms. The scan was cheap. The window was the killer.

## Key decisions

**Materialized-view families keyed by grain.** One view per report is the sprawl I wanted to avoid. A family is one shared rollup (client, day and a few bounded dimensions) that many report metrics read. The first version built three: security and blocks, traffic, and per-user and per-device activity.

**The cardinality rule.** Never key a family by domain, query name or IP. Those columns explode the rollup and turn an aggregate back into a raw table. Domain-level drill-downs stay on raw data, bounded by window and filter.

**Two-tier retention.** Raw logs live 90 days, which keeps privacy the default. Aggregates live 18 months, since they carry no row-level personal data. The compliance trail gets archived through a scheduled export before the purge, so the export pipeline doubles as the archive. Views don't capture history on their own, so each family is backfilled at deploy.

**Cursors with no total.** On the three heaviest reads I dropped offset pages and the window total for an opaque, two-way cursor. The log listing got a true keyset on `(timestamp, fingerprint)`, and the activity ranking and the profiles-cost report got cursors with no count. The UI gets Prev and Next and loses "page 7 of N" and jump-to-page. In exchange, the listing's memory tracks the page size alone.

**Oversized windows get rejected.** Later I capped every interactive report window at 30 days. A request for 90 days gets an error, because a caller who asked for 90 days must never receive 30 days of data labeled as 90.

## Result

All numbers come from that load test on the 637M-row client, warm cache:

| Aggregate read            | Raw log | View family |    Rows read | Speed-up |
| ------------------------- | ------: | ----------: | -----------: | -------: |
| Daily traffic, 30 days    |  1.10 s |     0.013 s |   637M → 120 |     ~84× |
| Top 10 blocked categories |  0.51 s |     0.006 s |  637M → 126k |     ~85× |
| Per-user activity ranking |  21.4 s |      1.85 s | 637M → 5,970 |     ~11× |

View reads stayed roughly flat, between 0.09 s and 1.85 s, whatever the client's size. Raw reads grow linearly with volume, so the gap only widens as customers grow.

For the listing, the query that died at 9.32 GiB came back in 0.366 s under a 2.5 GB cap with keyset pagination.

> [!NOTE]
> I pulled keyset back on one endpoint. The cursor shipped on the per-user activity ranking and the profiles-cost report. On the customer logs listing, the hottest page in the app, I restored offset pagination the next day to keep that page unchanged for the release. A smaller release I trusted beat a bigger one I couldn't fully de-risk. Keyset stayed where it paid.

The platform shipped in August 2026: 18 report endpoints, scheduling with three scope modes, email delivery through short-lived signed links, and PDFs rendered from the same report components the app uses.

## What I'd keep

- Build the load test before the architecture debate. Once the 1.5B rows were in, the numbers made the case for the views on their own.
- `LIMIT` won't save you from a window function without a partition. Read what the engine has to buffer.
- Shipping less on purpose is a valid engineering result. Kept where it paid, pulled back where the risk wasn't worth it.
