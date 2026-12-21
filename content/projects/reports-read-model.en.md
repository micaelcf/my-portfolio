Scheduled reports for EdgeDNS, Starti's DNS-security SaaS for MSPs, read from ClickHouse materialized views by time grain instead of the raw DNS query log, and go out by email as CSV and PDF. Three weeks in, I load-tested the design on 1.5 billion rows. With a warm cache, the top blocked categories read 85× faster from a view than from the raw log, 30 days of daily traffic for a client with 637 million rows came back in 13 ms instead of 1.10 s, and the test found the one listing query that ran out of memory.

Until this project, EdgeDNS customers had one way to take their data out. The platform logs every DNS query their devices make, and the reports page offered a manual CSV export of those logs, so an IT manager who wanted a monthly view of blocked threats for an executive had to export and build it alone. We wanted scheduled reports in CSV and PDF, delivered by email, starting with three: real-time threats, an executive summary and per-user activity.

I drove it, from the discovery session to the data model, the report API, the PDF pipeline and the report screens. A teammate built the render service that turns a page into a PDF, and another one built the shared cursor table the screens use. Most of this article is about what happened three weeks in, when I load-tested what I had built against 1.5 billion rows and found one query I still haven't shipped a fix for.

## Materialized views by time grain, decided on day one

The raw query log has one row per DNS query, so a report that reads it directly does work proportional to the customer's traffic. Raw reads only was the simplest option, but any rollup added later would start with no history, and one materialized view per report would be a mess to maintain. I went with families keyed by grain: a few shared rollups by client and day, plus a small set of bounded dimensions, that many report metrics read from. The first version had three: security and blocks, traffic, and per-user and per-device activity, which is two views.

A family stays small if it is never keyed by domain, query name or IP, because those columns explode the rollup back into a raw table, so domain drill-downs stay on raw data, bounded by the window and the filters. The cost I accepted was on the write side: with the views the codebase already had for productivity, every insert into the raw log now feeds ten of them.

```diagram wide Every insert feeds the views by grain; the report tiles read the views, and only the listing and drill-downs touch the raw log
<svg viewBox="0 0 720 336">
  <title>From DNS resolvers to the raw log, the views and the readers</title>
  <edge d="M160 92 H198" class="c1" packet="1.6"/>
  <edge d="M370 92 C398 92 398 61 423 61" class="c5" packet="1.6" delay="0.3"/>
  <edge d="M370 92 C398 92 398 121 423 121" class="c5" packet="1.6" delay="0.6"/>
  <edge d="M370 92 C398 92 398 181 423 181" class="c5" packet="1.6" delay="0.9"/>
  <edge d="M280 124 V260" class="c2"/>
  <edge d="M560 236 V260" class="accent" packet="1.4"/>
  <node x="10" y="60" w="150" h="64" icon="server" label="DNS resolvers" sub="log every query" class="c1"/>
  <node x="200" y="60" w="170" h="64" icon="database" label="Raw query log" sub="one row per query" class="c3"/>
  <group x="405" y="14" w="310" h="222" label="Views by grain" icon="layers" class="c5"/>
  <node x="425" y="36" w="270" h="50" icon="shield" label="Security and blocks" sub="per category, per hour" class="c5"/>
  <node x="425" y="96" w="270" h="50" icon="trend" label="Traffic" sub="per client, per day" class="c5"/>
  <node x="425" y="156" w="270" h="50" icon="users" label="Users and devices" sub="2 views: per user, per device" class="c5"/>
  <text x="560" y="226" class="sm mid muted">plus 6 older views: 10 per insert</text>
  <node x="160" y="262" w="240" h="58" icon="list" label="Listing, drill-downs" sub="read raw, bounded window" class="c2"/>
  <node x="425" y="262" w="270" h="58" icon="chart" label="Tiles, CSV, PDF" sub="read the views" class="accent"/>
</svg>
```

I also designed two-tier retention, 90 days for raw logs and 18 months for the aggregates, and wrote it into the migrations. Three days later I took the TTLs out, because retention on that cluster belongs to ops, who delete rows by hand on their own schedule. A view only sees inserts made after it exists, so each family also got a backfill script, run once at deploy from a runbook.

## A 1.5-billion-row load test, three weeks in

By mid-July the views were live in dev and the PDFs rendered, and nobody had measured any of it at scale. So I set up a load test at the worst case I could defend: 1.5 billion rows over 30 days, across four real clients of one account, with their real user and device IDs and synthetic traffic. The biggest client had 637 million rows in those 30 days, more than any real account is allowed to send in a month.

The old insert scripts wrote constant strings, which compress about a thousand times better than real traffic and make every read look cheap, and my own seeder would have taken about eight hours. So the data was generated inside the database, with domains on a Zipf curve over a long tail of random subdomains, business-hours traffic with a weekend dip, and blocks that matched their block method. The full set took about two hours, because every insert also fed the live views. Deleting a single client along the way turned out to rewrite another client's 637 million rows, for twenty minutes, before I killed it. The queries ran under production's limits, a 10 GB memory cap per query and a 60-second budget for interactive reads, on a dev workstation.

## The views held

On the biggest client, with a warm cache:

| Aggregate read            | Raw log |    View |    Rows read | Speed-up |
| ------------------------- | ------: | ------: | -----------: | -------: |
| Daily traffic, 30 days    |  1.10 s | 0.013 s |   637M → 120 |     ~84× |
| Top 10 blocked categories |  0.51 s | 0.006 s |  637M → 126k |     ~85× |
| Per-user activity ranking |  21.4 s |  1.85 s | 637M → 5,970 |     ~11× |

The comparison I cared about more was between clients. From the smallest client (169 million rows) to the biggest, raw reads grew 8 to 20 times, while the security and traffic views stayed under 0.1 s on both, cold. The per-user view went from 1.8 s to 4 s cold, because it keeps one row per user per day with an approximate count of distinct domains in each.

```chart Raw reads grew 16 times with the client; the view barely moved
title: Daily traffic for 30 days, cold cache
unit: s
Raw log, 169M-row client | 0.24 | muted
Raw log, 637M-row client | 3.89 | bad
View, 169M-row client | 0.03 | c5
View, 637M-row client | 0.09 | accent
```

## The listing didn't

The log listing, the page where a customer scrolls through raw queries, ran out of memory on any window wider than about one day on the biggest client. The smallest client failed on 30 days too, and filtering helped only while the match stayed small.

```chart The cliff sits somewhere between 30 and 115 million matching rows; past it, the listing dies at the 10 GB cap
title: Rows the listing had to hold, and what happened
unit: M rows
1 day, big client: 2.3 s | 25.4 | ok
30 days, small client, blocks: 18 s | 30 | ok
30 days, big client, blocks: died | 115 | bad
30 days, small client: died | 169 | bad
7 days, big client: died | 178 | bad
30 days, big client: died | 637 | bad
```

## One window function, 9.32 GiB

The query looked harmless (simplified, names changed):

```sql
SELECT *, count() OVER () AS total
FROM raw_query_log
WHERE client = ? AND day BETWEEN ? AND ?
ORDER BY timestamp DESC
LIMIT 50 OFFSET 0
```

Why does a page of 50 rows need gigabytes? Because `count() OVER ()` has no partition, so to stamp a total on 50 rows the engine first buffers every matching row with all its columns, and the `LIMIT` can't push down past the window. On the biggest client it asked for 9.32 GiB and died at the cap. Raising the cap only moves the cliff, since the full materialization is around 90 GiB, more than the whole machine has. A plain `count(*)` over the same rows took 104 ms, so the scan was cheap and the window function was the whole problem.

```diagram wide The total forces the engine to hold every row before it can keep 50; a keyset cursor reads one page and stops
<svg viewBox="0 0 720 306">
  <title>Offset page with a window total, against a keyset cursor</title>
  <text x="2" y="22" class="caps bad">Offset page with a total</text>
  <edge d="M166 82 H184" class="bad" packet="1.6"/>
  <edge d="M350 82 H368" class="bad" packet="1.6" delay="0.5"/>
  <edge d="M534 82 H552" class="dash"/>
  <node x="2" y="34" w="164" h="96" icon="database" label="Read the window" sub="637M rows, all columns" class="c3"/>
  <node x="186" y="34" w="164" h="96" icon="layers" label="Count all of it" sub="holds every row" class="bad"/>
  <node x="370" y="34" w="164" h="96" icon="filter" label="Sort, keep 50" sub="never gets there" class="muted"/>
  <node x="554" y="34" w="164" h="96" icon="cross" label="Asks 9.32 GiB" sub="killed at the 10 GB cap" class="bad"/>
  <text x="360" y="156" class="sm mid muted">A plain count(*) over the same rows: 104 ms.</text>
  <text x="2" y="182" class="caps accent">Keyset cursor</text>
  <edge d="M166 242 H184" class="accent" packet="1.6"/>
  <edge d="M350 242 H368" class="accent" packet="1.6" delay="0.5"/>
  <edge d="M534 242 H552" class="accent" packet="1.6" delay="1"/>
  <node x="2" y="194" w="164" h="96" icon="search" label="Seek to the cursor" sub="client + time key" class="c1"/>
  <node x="186" y="194" w="164" h="96" icon="list" label="Read one page" sub="50 rows, newest first" class="c1"/>
  <node x="370" y="194" w="164" h="96" icon="link" label="Next cursor" sub="no total count" class="c1"/>
  <node x="554" y="194" w="164" h="96" icon="check" label="1.67 GB peak" sub="next pages: 0.47 GB" class="ok"/>
</svg>
```

## The fix I rolled back the next night

On July 14 I replaced the offset pages on the three heaviest reads with an opaque two-way cursor that carries no total. On the listing that meant a true keyset: seek past the last timestamp seen, with a tiebreaker, and read the next page straight from the primary key. The screen kept Prev and Next and lost "page 7 of N" and sorting by anything other than time. In the load test the first page peaked at 1.67 GB and the following ones at 0.47 GB.

The next night I reverted it on the listing. It is the most used page in the app, and I didn't want it to change in this release. The cursor stayed on the per-user activity ranking and on one other heavy report, where it paid: in the load test, the account-wide user ranking went from 7.3 s cold and 2.95 GB to 3.66 s.

The revert also brought the window function back, and it is still in production. The listing opens on a single day, which is safe, but a wide window on a big client would still hit the wall. I parked that as a known risk, with the fix already written and measured.

## A 90-day request gets an error

In September I capped every analytical report window at 30 days. A request for 90 days gets an error, because a caller who asked for 90 days must never receive 30 days of data labelled as 90, and the stored dates stay exactly as sent, since they feed the key that deduplicates exports. The quarterly schedule had to go, because every run would break the cap. The cap doesn't cover the log listing, which is one more reason that risk is written down.

## Two bugs that were mine

The backfill script bounded only the start of its window. Run after the views went live, which is the only time anyone would run it, it re-added days the views had already captured, and since the aggregate states add up, the inflation was silent and permanent. I caught it in August, before release: on a scratch schema replaying the real deploy order, the old version read 2.0 times the raw rows on the live day. The fix bounds both ends to a cutover day passed as a query parameter with no default, so forgetting it fails loudly.

```diagram wide Bounded on both ends, the backfill and the live views never count the same day
<svg viewBox="0 0 720 290">
  <title>Backfill window before and after the cutover fix</title>
  <rect x="322" y="22" width="156" height="126" rx="10" class="bad fill"/>
  <line x1="330" y1="16" x2="330" y2="258" class="muted dash"/>
  <text x="336" y="16" class="sm muted">cutover day</text>
  <text x="10" y="18" class="caps bad">Before</text>
  <node x="10" y="30" w="460" h="50" icon="refresh" label="Backfill" sub="last 90 days, no upper bound" class="c3"/>
  <node x="330" y="90" w="380" h="50" icon="layers" label="Live views" sub="from the cutover day on" class="c5"/>
  <text x="400" y="166" class="sm mid bad">counted twice: 2.0× the raw rows</text>
  <text x="10" y="192" class="caps ok">After</text>
  <node x="10" y="202" w="316" h="50" icon="refresh" label="Backfill" sub="ends the day before cutover" class="c3"/>
  <node x="334" y="202" w="376" h="50" icon="layers" label="Live views" sub="the cutover day is theirs alone" class="c5"/>
  <text x="360" y="280" class="sm mid ok">1.0× on every day, and no cutover set means it won't run</text>
</svg>
```

The other one was time zones. The day came out in São Paulo time and the hour in UTC, so an event at 23:00 in São Paulo was stored on the right day at 2 in the morning, and it showed up 21 hours off on the threats timeline and the heatmap. A view's query is frozen when it's created, so the fix meant recreating the families.

## How I worked with the agent

I built this with a coding agent. The decisions came out of a discovery session where it interviewed me branch by branch, then it wrote, and I reviewed and sent it back until it was right. It also ran the seeding and the benchmark under my direction. I read the query plans myself before trusting a conclusion, and one write-up did call a 5 GB read an out-of-memory crash against a 10 GB cap, and had to take it back.

## Where it is now

The work merged for release at the end of August 2026 and went out in late September: 18 report endpoints in the first API handoff, schedules for one client, a set of clients or a whole account, email delivery through links that expire in 48 hours, and PDFs that a headless browser renders from the same report pages the app shows.

Some of the plan didn't ship. There is no automatic retention, the compliance report is still on the roadmap, and I dropped the year-over-year comparison because 18 months of aggregates don't exist yet. The load test was synthetic and ran on a workstation, and its domain mix is tamer than real malware traffic, which can invent random subdomains without end.

## What 1.5 billion rows taught me

- A load test after the design still earns its time. This one confirmed the views and found the one bug nobody had been looking for.
- `LIMIT` won't save a query from a window function without a partition, so read what the engine has to hold before it can stop.
- A rollback is a decision with a cost. Write the risk down next to it, together with the fix that's waiting.
- Bound a backfill on both ends, and make it refuse to run without its cutover.
