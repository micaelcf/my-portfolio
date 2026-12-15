## Context

On each billing cycle day, finance closes the invoices of every billable account in one action. Closing is irreversible: a closed invoice is frozen and goes out to the customer.

That action was a single synchronous HTTP request. The browser held it open while the server resolved every account on that cycle day, wrote one invoice each and returned every result inline.

## The problem

At the 5,000-account target scale, the request outlived the gateway's timeout of about 60 s. The browser got a 504 while the server kept committing behind it. So the operator saw an error, invoices were still closing, and there was no job id and no list of what had closed.

It failed three ways:

1. **Timeout mid-commit** on an action you can't undo.
2. **No foresight.** Nobody could see how many accounts, or how much money, a run would touch before pressing the button.
3. **Unbounded payload.** Thousands of rows came back inline, bloating the response and the render.

Then I found a complication the new contract didn't mention. A distributor doesn't close as one invoice. It cascades into its consolidated invoice plus every active sub-account's invoice, in one atomic transaction. The contract assumed one account, one invoice.

The frontend had already shipped against the new flow. Nothing closes without a successful enqueue, so shipping it first carried no data risk. The API was mine to design.

## Key decisions

I ran a design session that closed 16 decisions, each with the alternatives I rejected and why.

```text
scope → preview (writes nothing) → enqueue (returns a job id)
      → poll every 3 s → paginated report
      ↺ reload the page: re-attach to the active job
```

**Job state lives in the database.** I mirrored the existing report-export jobs: a state table in MySQL, with the queue as transport only. Redis-only state couldn't paginate the report or resume after a restart. A hybrid meant two sources of truth to reconcile after a crash.

**One unit is one top-level account.** A distributor counts once, and its cascade is internal to that unit. Flattening sub-accounts into the count would double the money, since the consolidated amount already includes them, and progress would jump by N on a single commit. Nesting them needed a contract change the frontend didn't have.

**Skip and continue.** A failing account becomes a skipped item with its reason, and the run moves on. "Failed" is reserved for fatal errors. One flaky account never strands the other 4,999 after irreversible commits.

**Item rows are the resume cursor.** If the worker dies, the queue requeues the job. On re-entry it skips units that already have a row and seeds its counters from them. A plain idempotent re-walk was simpler, but closes from before the crash would have shown up as "already closed" skips and muddied the report.

**The preview counts exactly and estimates the money.** Eligible and skipped counts, broken down by reason and plan, are cheap exact aggregates. The total amount is approximate and flagged as such, built from each account's last closed invoice. An exact total in the preview means running the heavy per-account billing math we were moving to a worker. The preview itself would time out at 5,000. So the choice was an exact number that takes as long as the close itself, or an approximate one now. The exact amount lands on the job while it runs.

**One active job per closing date.** Enqueuing the same date again returns the job already running, which stops duplicate scans and races on the same account set. Different dates still run side by side.

**Cancel at unit boundaries, with no rollback.** A cascade in flight finishes atomically, and the job ends in a clean "cancelled" state. The export pipeline reported a cancel as "failed", and I didn't want finance reading that.

**Progress is derived from the items.** Processed, closed, skipped and the running total are aggregates over item rows. There's no counter to drift.

## Killing the N+1

Closing an account runs the billing engine, and the engine fetched the same plan three times per account. Across 5,000 accounts it also re-fetched the same handful of plans and price tables, plus one duplicate check per account.

I left the billing code untouched. The worker builds it with read-through cache decorators that implement the same repository interfaces, scoped to one run, so a run sees one consistent price snapshot. Batch prefetches replaced the point lookups: one query for account names, and one `IN` query for accounts already closed in the period, in place of about 5,000 duplicate checks. The live billing endpoints kept their uncached repositories.

I proved it with call counts. A production-scale fixture of 5,000 mixed accounts drives every outcome, and atomic counters assert that underlying lookups equal the number of distinct ids and that the duplicate check runs exactly once. Counts are deterministic, so the test can't flake the way a timing would.

## Result

- The close returns a pending job right away, whatever the account count.
- Finance sees counts and an estimated total before committing, then live progress, then a paginated report with every closed and skipped account and why.
- A crash or a reload resumes the job, and re-running a period skips whatever already closed.
- The reference-data N+1 is gone, proven by call counts.
- I built it in June 2026 and it went out in the July 2026 release, with an integration suite for the distributor cascade.

## What I'd keep

- On an irreversible action, design the failure path first. Skip-and-continue plus a resume cursor is what makes the button safe to press.
- An honest approximate number now beats an exact one that never arrives. Label it, and give the exact one when it's real.
