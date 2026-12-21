On EdgeDNS, Starti's DNS-security SaaS for MSPs, finance closes each billing day's invoices with one button, and that button was a single synchronous HTTP request. At the target scale of 5,000 accounts on one cycle day, it would time out halfway through the one billing action nobody can undo. I rebuilt the close as a background job with its state in a MySQL table: finance previews the run, follows it, can cancel it, and a crash picks it up where it stopped. The duplicate check for top-level accounts went from one query per account to one per run, and 74 new specs cover it, from a 5,000-account fixture to a real-MySQL suite.

Closing is the one billing action we can't undo, because a closed invoice becomes a frozen snapshot. The old button held the request open in the browser while the server walked every account and wrote one invoice each. At 5,000 accounts that request would outlive the proxy's 60-second timeout, and finance would get a 504 while the server kept closing invoices behind it, with no job id and no list of what had closed.

Nobody had hit that 504 yet, and I preferred to fix it before the first cycle day that did. I owned it end to end, from the design session and the RFC to the API, the worker and the frontend flow. I had also written the original synchronous close and the billing engine under it, between December and February, so in a way I was fixing my own code.

```diagram wide One request held open for the whole close becomes a job the browser follows
<svg viewBox="0 0 720 340">
  <title>The synchronous close and the job that replaced it</title>
  <group x="8" y="14" w="704" h="124" label="Before: one request held open" icon="warning" class="bad"/>
  <edge d="M182 76 H206" class="muted"/>
  <edge d="M350 76 H374" class="muted"/>
  <edge d="M514 76 H538" class="bad" packet="1.2"/>
  <node x="24" y="44" w="158" h="64" icon="browser" label="Browser" sub="holds the call" class="c1"/>
  <node x="210" y="44" w="140" h="64" icon="router" label="Proxy" sub="cuts at 60 s" class="warn"/>
  <node x="378" y="44" w="136" h="64" icon="server" label="API" sub="closes 5,000" class="c2"/>
  <node x="542" y="44" w="152" h="64" icon="invoice" label="Invoices" sub="keep closing" class="bad"/>
  <text x="360" y="128" class="sm mid muted">The browser shows a 504 while the API keeps closing invoices behind it.</text>
  <group x="8" y="170" w="704" h="162" label="After: a job" icon="process" class="accent"/>
  <edge d="M174 250 H194" class="accent" packet="1.6"/>
  <edge d="M348 250 H368" class="accent" packet="1.6" delay="0.5"/>
  <edge d="M522 250 H542" class="accent" packet="1.6" delay="1"/>
  <node x="24" y="200" w="150" h="100" icon="search" label="Preview" sub="counts + estimate" class="c5"/>
  <node x="198" y="200" w="150" h="100" icon="rocket" label="Start" sub="job id right away" class="c1"/>
  <node x="372" y="200" w="150" h="100" icon="process" label="Worker" sub="account by account" class="c2"/>
  <node x="546" y="200" w="150" h="100" icon="list" label="Report" sub="closed and skipped" class="ok"/>
  <step n="1" x="38" y="200" class="c5"/>
  <step n="2" x="212" y="200" class="c1"/>
  <step n="3" x="386" y="200" class="c2"/>
  <step n="4" x="560" y="200" class="ok"/>
  <text x="360" y="320" class="sm mid muted">The browser polls the job every 3 s and re-attaches to it after a reload.</text>
</svg>
```

## A 504 that hadn't happened yet

The timeout is the obvious problem and the worst one, because it lands in the middle of commits nobody can reverse. The operator sees an error, invoices are still closing, and the only way to know what happened is to ask an engineer to look at the database. Two smaller problems rode along with it. Nobody could see how many accounts or how much money a run would touch before pressing the button, and the response carried every result inline, thousands of rows for the browser to render at once.

## The contract forgot about distributors

I started from the screen. With a coding agent working in the frontend repository, I rebuilt the page as an async flow: pick the scope, preview, start, poll, then read a paginated report. The agent also wrote down the API contract the page expected. Shipping the page before the API carried no risk to data, because nothing closes without a successful start, and until the API landed the new calls only failed.

Then I sat down to design the API, and the contract had one wrong assumption, in code I knew very well. It assumed one account closes one invoice. The day before, I had shipped the [cascade close for distributors](/projects/distributor-billing), our resellers: a distributor closes its consolidated invoice plus the invoice of every active sub-account, all in one transaction. The contract didn't know the cascade existed, and to be fair it was one day old.

Why does that matter for a progress bar? Because the unit you count decides the money. If I flattened sub-accounts into the count, the total would count their money twice, since the consolidated invoice already includes them, and progress would jump by N on a single commit. Nesting them under the distributor needed a contract change the page didn't have. So one unit is one top-level account: a distributor counts once, and its cascade lives inside that unit. I accepted one behavior change for it, a sub-account skipped inside a cascade no longer shows up as its own row in the report.

```diagram wide A distributor closes as one unit: its whole cascade is one transaction, one report row and one tick of progress
<svg viewBox="0 0 720 256">
  <title>The counting unit for a distributor cascade</title>
  <edge d="M228 112 L90 134" class="c2" packet="1.8"/>
  <edge d="M228 112 V134" class="c2" packet="1.8" delay="0.6"/>
  <edge d="M228 112 L366 134" class="c2" packet="1.8" delay="1.2"/>
  <edge d="M448 132 C472 132 472 65 496 65" class="accent"/>
  <edge d="M448 132 C472 132 472 139 496 139" class="accent" packet="1.6"/>
  <edge d="M448 132 C472 132 472 213 496 213" class="accent"/>
  <group x="8" y="24" w="440" h="216" label="Distributor: one unit" icon="company" class="c2"/>
  <node x="28" y="52" w="400" h="60" icon="invoice" label="Consolidated invoice" sub="already includes the sub-accounts" class="c2"/>
  <node x="28" y="136" w="124" h="60" label="Sub-account" sub="invoice" class="c1"/>
  <node x="166" y="136" w="124" h="60" label="Sub-account" sub="invoice" class="c1"/>
  <node x="304" y="136" w="124" h="60" label="Sub-account" sub="invoice" class="c1"/>
  <text x="228" y="224" class="sm mid muted">All of it commits in one transaction, or none of it does.</text>
  <node x="500" y="36" w="212" h="58" icon="list" label="1 report row" sub="consolidated invoice" class="accent"/>
  <node x="500" y="110" w="212" h="58" icon="counter" label="1 progress tick" sub="after the commit" class="accent"/>
  <node x="500" y="184" w="212" h="58" icon="coin" label="Money counted once" sub="no double total" class="accent"/>
</svg>
```

## The job state lives in a MySQL table

I designed the API in one long session where a grilling skill interviewed me one question at a time, and before I answered each one we read the code it touched. That audit is where the cascade showed up. These were the calls that shaped the job:

| Question                          | What I picked                                                                                                          | What I rejected, and why                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Where the job state lives         | A table in MySQL, with the queue only carrying the job id, the same pattern as the report-export jobs a teammate built | State only in the queue's store can't page the report or survive a restart, and a hybrid leaves two sources of truth to reconcile after a crash |
| Where each account's outcome goes | Its own table, one row per account                                                                                     | Tagging the invoices table ties frozen data to an admin tool, and a JSON blob can't be paged at 5,000                                           |
| Two people closing the same day   | One active job per closing date; starting it again returns the job already running                                     | A lock per admin still lets two admins race on the same date                                                                                    |
| Where the worker runs             | Its own worker pool, at most two jobs at once                                                                          | Sharing the export pool lets a flood of one starve the other                                                                                    |

Progress has no counters. Processed, closed, skipped and the running total are aggregates over the item rows, so there's no stored counter to drift after a crash.

## A bad account or a dead worker can't strand the run

The old close returned on the first error. On a run of irreversible commits, that means one broken account stops everything after it, with part of the day already closed. Now a failing account becomes a skipped row with its error as the reason, and the run moves on. A job ends as failed only on a fatal error, like not being able to resolve the list of accounts at all.

The item rows are also the resume cursor. If the worker dies, the queue picks the job up again, and the worker builds the set of accounts that already have a row and skips them. Progress comes from those same rows, so the bar is already right when the job comes back. I considered a plain idempotent re-walk, which is simpler, but every account closed before the crash would come back as an "already closed" skip, and the report would lie about what the run did.

```diagram wide Item rows are the resume cursor: after a crash the worker skips every account that already has a row
<svg viewBox="0 0 720 260">
  <title>Resuming a close job after the worker dies</title>
  <edge d="M327 102 V158" class="bad" label="queue retries the job" lx="327" ly="130"/>
  <text x="24" y="34" class="caps muted">First try</text>
  <node x="24" y="46" w="62" h="56" label="#1" sub="closed" class="ok"/>
  <node x="92" y="46" w="62" h="56" label="#2" sub="closed" class="ok"/>
  <node x="160" y="46" w="62" h="56" label="#3" sub="skipped" class="warn"/>
  <node x="228" y="46" w="62" h="56" label="#4" sub="closed" class="ok"/>
  <node x="296" y="46" w="62" h="56" label="#5" sub="crash" class="bad"/>
  <node x="364" y="46" w="62" h="56" label="#6" sub="waiting" class="muted"/>
  <node x="432" y="46" w="62" h="56" label="#7" sub="waiting" class="muted"/>
  <node x="500" y="46" w="62" h="56" label="#8" sub="waiting" class="muted"/>
  <node x="568" y="46" w="62" h="56" label="…" class="muted"/>
  <node x="636" y="46" w="62" h="56" label="#5,000" sub="waiting" class="muted"/>
  <text x="24" y="150" class="caps muted">Retry</text>
  <node x="24" y="162" w="62" h="56" label="#1" sub="has row" class="c5"/>
  <node x="92" y="162" w="62" h="56" label="#2" sub="has row" class="c5"/>
  <node x="160" y="162" w="62" h="56" label="#3" sub="has row" class="c5"/>
  <node x="228" y="162" w="62" h="56" label="#4" sub="has row" class="c5"/>
  <node x="296" y="162" w="62" h="56" label="#5" sub="closing" class="accent"/>
  <node x="364" y="162" w="62" h="56" label="#6" sub="waiting" class="muted"/>
  <node x="432" y="162" w="62" h="56" label="#7" sub="waiting" class="muted"/>
  <node x="500" y="162" w="62" h="56" label="#8" sub="waiting" class="muted"/>
  <node x="568" y="162" w="62" h="56" label="…" class="muted"/>
  <node x="636" y="162" w="62" h="56" label="#5,000" sub="waiting" class="muted"/>
  <text x="360" y="248" class="sm mid muted">Accounts with a row are skipped, and progress is counted from those same rows.</text>
</svg>
```

Cancel works at account boundaries, with no rollback. A cascade in flight finishes its transaction, and the job ends as cancelled. The export jobs I copied report a cancel as "failed", and I didn't want finance reading that on a run they stopped on purpose.

## The preview counts exactly and estimates the money

The preview counts eligible accounts by plan and skipped ones by reason, and both counts are exact and cheap. The money is an estimate, built from each account's most recent closed invoice and flagged as approximate. An exact total means running the billing math for every account, which is the slow part I was moving into a worker, so an exact preview would time out at 5,000 just like the old close. The exact amount builds up on the job as it runs.

## Read-through caches for an N+1 I wrote myself

Closing one account runs the billing engine, and the engine fetched the same plan three times per account and the price tables up to three times, plus one duplicate check and one distributor lookup per account. Across 5,000 accounts it fetched the same handful of plans over and over. That engine was mine, so this N+1 was mine too.

I left the billing code untouched. The worker builds the engine with read-through cache decorators that implement the same repository interfaces, scoped to one run, which also gives the run one consistent price snapshot. Batch queries replaced the per-account lookups: one for account names, one `IN` query for the accounts already closed in the period, and one for distributor detection. The live billing endpoints keep their uncached repositories.

```diagram wide Per run, every per-account lookup became one batch query, and reference data loads once per distinct row
<svg viewBox="0 0 720 300">
  <title>Lookups per run before and after, at 5,000 accounts</title>
  <text x="8" y="20" class="caps muted">Before, per run</text>
  <text x="400" y="20" class="caps accent">After, per run</text>
  <edge d="M330 59 H396" class="accent" packet="1.6"/>
  <edge d="M330 119 H396" class="accent" packet="1.6" delay="0.4"/>
  <edge d="M330 179 H396" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M330 239 H396" class="accent" packet="1.6" delay="1.2"/>
  <node x="8" y="34" w="320" h="50" icon="search" label="Duplicate check per account" sub="5,000 at the target scale" class="bad"/>
  <node x="400" y="34" w="312" h="50" icon="check" label="One IN query for the period" sub="1 query for top-level accounts" class="ok"/>
  <node x="8" y="94" w="320" h="50" icon="company" label="Distributor lookup per account" sub="5,000 at the target scale" class="bad"/>
  <node x="400" y="94" w="312" h="50" icon="check" label="One batch query" sub="1 query" class="ok"/>
  <node x="8" y="154" w="320" h="50" icon="user" label="Name lookup per account" sub="5,000 at the target scale" class="bad"/>
  <node x="400" y="154" w="312" h="50" icon="check" label="One query for all names" sub="1 query" class="ok"/>
  <node x="8" y="214" w="320" h="50" icon="layers" label="Same plan fetched 3 times" sub="per account, plus price tables" class="bad"/>
  <node x="400" y="214" w="312" h="50" icon="check" label="Once per distinct plan" sub="cached for the run" class="ok"/>
  <text x="360" y="290" class="sm mid muted">Before counts come from reading the code; after counts are asserted by the 5,000-account test.</text>
</svg>
```

I proved it with call counts instead of a timing. A fixture of 5,000 accounts (4,500 eligible, 500 already closed, 50 distributors) asserts that each batch query runs exactly once, and the cache specs assert one underlying fetch per distinct id. Counts are deterministic, so the test can't flake the way a timing would. The honest caveat is that inside a distributor cascade each sub-account still gets its own duplicate check, and the worker re-reads the job before every account to see whether it was cancelled.

## The bug below the mocks

In the design session I decided to skip integration tests. The old integration harness was commented out and used a library our test rules ban, so I went unit-first, with mocked repositories. Three days after the main implementation, that call cost me a bug. A job for all accounts stored its scope as SQL NULL in a JSON column, every read of that job failed with a 500, and the worker got stuck on it. A mock never scans a real column, so no unit test could see it. I stored the scope as an empty JSON array and added an integration suite against a real MySQL for the job's repository, the layer the mocks skip.

## How I worked with the agents

The frontend and its contract came out of a coding agent in the app repository, with me reviewing and sending it back until the flow was right. For the API I let the grilling skill interview me instead of writing the design alone: it asks, we read the code together, I decide, and it writes down the decision with the options I rejected. The contract's blind spot is the part I remember, because an agent wrote it from the screen's point of view and the code audit in the next session is what caught the cascade.

## Where it stands

The design session ran on June 4, 2026, the API and the worker were done on June 10, and the fix and the integration suite came on June 13. It went out in the July 2026 release. The 5,000 accounts are a target, the scale the design was built ahead of, and I don't have a timed run at that size yet, so today the proof is the call counts and the design, without a production measurement behind them.

## What I'd take to the next one

- Fix an irreversible action before its first failure. A projected 504 on a button you can't undo was enough reason, and waiting for the real one means rebuilding what closed from the database.
- Count the unit the way the money counts. A distributor is one unit because its invoice already contains the others.
- An approximate number now, labeled as approximate, beats an exact one that times out.
- Unit-first is fine, but give anything that writes to a real column one test against the real database.
