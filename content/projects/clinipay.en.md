## Context

A patient at a clinic wants to finance a treatment. The front desk shouldn't have to try lenders one by one while the patient waits.

CliniPay fixes that flow. The clinic fills in the patient's signup once, the backend asks 4 lenders in parallel, and each answer shows up live on screen. Within 10 seconds the flow moves on with whatever came back. The patient compares the offers side by side and picks one, and an ops backoffice watches the lenders.

I built it solo, from the decisions to the CI, in about 30 hours.

## The problem, concrete

Fanning out 4 HTTP calls is the easy part. The hard part is everything around them:

- **Any lender can misbehave.** It can be slow, return a 500 or never answer, and one slow lender can't hold the others back.
- **10 seconds is a hard budget.** At the deadline, a call still open gets cut off and that lender shows as unavailable.
- **People double-click.** A second click or a network retry can't create a second consultation.
- **The status has to be live,** and a page reload has to rebuild it exactly.
- **This is money and personal data.** Rounding has to be exact, and the patient's CPF (the Brazilian tax ID) can never leak into a public response or a URL.

## What I did, and why

### Queues in Postgres, jobs in the same transaction

Redis with BullMQ was the obvious pick. I chose pg-boss on Postgres instead.

The deciding argument: the lender jobs are created **in the same transaction** as the consultation. There's no state where a consultation exists and its jobs don't, or the other way round. It's also one less piece of infrastructure to run. The cost is more load on the database and a separate worker process, which is fine at this volume.

Each lender is its own job. The `POST` answers `202` right away, and a slow lender only delays itself.

### The deadline is a job too

A `setTimeout` in the API dies with the process. So the deadline is a job scheduled at creation + 10 s, which survives restarts and a slow worker. Reads also finalize a consultation that's past its deadline, so a stuck queue can't leave the screen spinning.

The finalizer racing a late worker is exactly the kind of bug that ships unnoticed, so it has its own integration tests on a real Postgres.

### No retries inside the 10 seconds

Retrying a failing lender spends the whole flow's budget on one lender. I treated that as a product decision: a predictable 10 seconds matters more to the person at the front desk than one more attempt.

So there are no retries. A per-lender circuit breaker stops calling a lender that keeps failing, and the backoffice has an on/off switch per lender. The accepted cost is that a one-off failure shows as "unavailable".

### Idempotency at the door

Every submission carries an `Idempotency-Key`, so double clicks and network retries never duplicate a consultation. A patient is capped at 5 consultations per 24 hours. Two open tabs still make two consultations, and I accepted that.

### Live status over SSE, with a snapshot first

| Option    | Verdict                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------ |
| **SSE**   | Chosen. The flow only goes server → browser, it's plain HTTP, reconnects natively and passes through the proxy unchanged |
| Polling   | Laggy or wasteful. Kept as the fallback when SSE doesn't get through                                                     |
| WebSocket | Two-way for no reason, and more infrastructure for the same result                                                       |

Every connection starts with the **full snapshot**. Postgres `LISTEN/NOTIFY` only says "re-read", and a re-read every 2 seconds covers a lost notification. If 2 connections in a row fail, or the stream stalls behind a proxy, the page switches to polling and says the live connection is unstable. A late poll response is dropped, so the page never goes back to an older state.

### Money in cents, the CPF encrypted

Money is stored as integer cents, and the installment uses the Price formula with half-up rounding, all in one pricing service.

The CPF is encrypted with AES-256-GCM, and lookups go through an HMAC index:

```sql
cpf_hmac        bytea    -- deterministic, for lookups
cpf_ciphertext  bytea    -- AES-256-GCM
cpf_key_version smallint
```

Public responses carry no CPF and no other personal data, and the consultation URL is a capability link with nothing personal in it.

### One API, no SSR

The frontend only talks to the API through a typed Eden client, with no server rendering. That keeps one contract, ready for a native app. The cost is a first paint that waits for JavaScript.

## How I built it

I built it with an AI agent through [EF Harness](https://github.com/micaelcf/ef-harness), my own plugin for spec-driven work with agents.

| Who decided                                 | Decisions |
| ------------------------------------------- | --------- |
| Me                                          | 47        |
| I asked, the agent designed                 | 13        |
| The agent recommended, I accepted           | 18        |
| The agent, during implementation and audits | 17        |

The stack, the scope, the business rules, pg-boss over Redis and the circuit breakers were mine. Discovery produced 247 checks with named proofs. Then 3 adversarial audits ran: FAIL, FAIL, PASS. The failing ones caught data leaks and a dev server exposed on the network.

## Result

- **274 unit and integration tests** on a real Postgres, with no factories, plus **81 browser E2E tests**.
- The tests aim at what breaks: CPF check digits, Price cents, a lender that never answers, the finalizer racing a late worker, 2 simultaneous offer choices, blocked SSE falling back to polling.
- CI on GitHub Actions with 4 required checks, including the full E2E suite against the same stack `bun run up` starts.
- One command brings up Postgres, Caddy with local HTTPS, migrations, the app and the worker.

Two things I'm upfront about. The lenders are simulated behind an adapter interface, so a real integration swaps the adapter. And one simulated lender's breaker trips in about 7% of normal windows, which needs a threshold tweak. There's no public deploy yet.

## What I'd keep

- When a job must exist if and only if a row exists, put the queue in the same database.
- Time budgets are product decisions. "No retries" was a call about the person waiting at the front desk.
- Send a snapshot first and treat notifications as hints. Reconnects and reloads stop being special cases.
