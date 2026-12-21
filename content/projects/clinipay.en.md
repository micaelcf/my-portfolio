CliniPay is a pre-approval system I built alone with a coding agent: a clinic fills in a patient's signup once, four simulated lenders get asked in parallel, and each answer appears on screen as it arrives, so within 10 seconds the patient compares offers by lowest installment or lowest total cost. The queues run inside Postgres with pg-boss, so one transaction creates the consultation and every job it needs, and the 10-second deadline is a job too, which survives a restart. It has 274 unit and integration tests, 93 of them against a real Postgres, and 81 browser E2E tests.

A patient at the clinic's front desk wants to finance a treatment, and four lenders could say yes. CliniPay asks all of them at once, and behind it an ops backoffice watches the health of each lender and can switch one off.

From the first design question to the CI, I made the product and architecture calls, reviewed what the agent wrote, tested the product by hand and sent it back until it was right. It took about 33 hours on the clock from the first prompt to the finished build, a night's sleep and two PC restarts included. The lenders are simulated behind an adapter, and I'll say more about that at the end.

## Duna doesn't fit in ten seconds

The rules are simple to state: four lenders, each with its own speed and its own approval rule, and a 10-second budget for the whole consultation. Aurora answers in half a second to a second and a half, Cedro in one to three seconds, Boreal in two to five. Duna takes anywhere from 4 to 15 seconds and fails with an HTTP 500 three times out of ten, so a good part of the time it can't make it at all.

```diagram wide Each lender answers in its own window, and Duna's runs past the 10-second line, so the deadline has to cut it off
<svg viewBox="0 0 720 300">
  <title>Answer windows of the four simulated lenders against the 10-second deadline</title>
  <line x1="160" y1="20" x2="160" y2="252" class="faint"/>
  <line x1="335" y1="20" x2="335" y2="252" class="faint"/>
  <line x1="510" y1="20" x2="510" y2="252" class="warn thick"/>
  <line x1="685" y1="20" x2="685" y2="252" class="faint"/>
  <node x="8" y="24" w="140" h="50" icon="company" label="Aurora" class="c1"/>
  <node x="8" y="82" w="140" h="50" icon="company" label="Cedro" class="c5"/>
  <node x="8" y="140" w="140" h="50" icon="company" label="Boreal" class="c2"/>
  <node x="8" y="198" w="140" h="50" icon="company" label="Duna" class="c3"/>
  <rect x="177" y="35" width="35" height="28" rx="6" class="c1 fill"/>
  <rect x="195" y="93" width="70" height="28" rx="6" class="c5 fill"/>
  <rect x="230" y="151" width="105" height="28" rx="6" class="c2 fill"/>
  <rect x="300" y="209" width="210" height="28" rx="6" class="c3 fill"/>
  <rect x="510" y="209" width="175" height="28" rx="6" class="bad ghost"/>
  <text x="224" y="54" class="sm muted">0.5 to 1.5 s</text>
  <text x="277" y="112" class="sm muted">1 to 3 s</text>
  <text x="347" y="170" class="sm muted">2 to 5 s</text>
  <text x="312" y="228" class="sm">4 to 15 s, 30% fail</text>
  <text x="598" y="228" class="sm mid bad">cut off</text>
  <text x="160" y="272" class="sm mid muted">0 s</text>
  <text x="335" y="272" class="sm mid muted">5 s</text>
  <text x="510" y="272" class="sm mid warn b">10 s deadline</text>
  <text x="685" y="272" class="sm mid muted">15 s</text>
</svg>
```

Fanning out four HTTP calls takes a few lines of code, and the rest of the project lives around them. A slow lender can't hold the other three back. The deadline has to survive a restart of the API. A double click or a network retry can't create a second consultation, and a page reload has to rebuild the screen exactly. And this is money and personal data, so rounding has to be exact and the patient's CPF (the Brazilian tax ID) can never show up in a public response or a URL.

## Queues in Postgres with pg-boss

I didn't want a second datastore only for queues, so I went with pg-boss, which runs the queues inside Postgres. My note at the time was basically a link to [youjustneedpostgres.com](https://youjustneedpostgres.com/).

With the queue in Postgres, the jobs are born in the same transaction as the consultation. When the clinic submits, one transaction creates the consultation with its deadline, four lender attempts marked as pending, one job per lender on its own queue, and a finalizer job that only starts at the deadline. Then it commits and the API answers `202` with the id. A consultation can't exist without its jobs, or the other way round. The cost is more load on the database and a separate worker process, which is fine at this volume.

```diagram wide One transaction creates the consultation and every job it will ever need, so one can't exist without the other
<svg viewBox="0 0 720 320">
  <title>The consultation, its lender jobs and its finalizer, born in one transaction</title>
  <edge d="M140 120 H186" class="c1" packet="1.6"/>
  <edge d="M190 270 H74 V162" class="ok" label="202 + id" lx="130" ly="270"/>
  <edge d="M440 144 C462 144 462 96 480 96" class="c3" packet="1.6" delay="0.6"/>
  <edge d="M440 212 C462 212 462 214 480 214" class="dash"/>
  <node x="8" y="96" w="132" h="64" icon="browser" label="Clinic form" sub="POST + key" class="c1"/>
  <group x="190" y="24" w="250" h="272" label="One transaction" icon="database" class="accent"/>
  <node x="206" y="48" w="218" h="56" icon="doc" label="Consultation" sub="deadline: now + 10 s" class="c2"/>
  <node x="206" y="116" w="218" h="56" icon="list" label="4 lender jobs" sub="one queue per lender" class="c3"/>
  <node x="206" y="184" w="218" h="56" icon="timer" label="Finalizer job" sub="starts at the deadline" class="warn"/>
  <node x="482" y="64" w="230" h="64" icon="server" label="Lender workers" sub="call with the time left" class="c3"/>
  <node x="482" y="182" w="230" h="64" icon="clock" label="Finalizer" sub="pending becomes unavailable" class="warn"/>
  <step n="1" x="22" y="96" class="c1"/>
  <step n="2" x="204" y="24"/>
  <step n="3" x="496" y="64" class="c3"/>
  <step n="4" x="496" y="182" class="warn"/>
</svg>
```

## The deadline is a job too

A `setTimeout` in the API dies with the process. So the deadline is the finalizer job, scheduled at creation plus 10 seconds, and it survives a restart. Each lender worker calls with an abort signal set to the time left, and when the finalizer runs, every attempt still pending becomes unavailable and the consultation settles. Reads also finalize a consultation past its deadline, so a stuck queue can't leave the screen spinning.

The race between the finalizer and a late worker is the kind of bug that ships unnoticed, so the worker's update only applies while the attempt is still pending, and an integration test on a real Postgres pins that case. Parallel load found a different bug: locking the consultation row with `FOR UPDATE` deadlocked against the offer inserts, and `FOR NO KEY UPDATE` fixed it. On the local stack, a consultation where all four lenders approved settled in 5.2 seconds, so the deadline only matters when a lender goes quiet.

## No retries, and a circuit breaker I got wrong

Why no retries inside the 10 seconds? Because a retry spends the whole flow's budget on one lender, and a retried pre-approval is a second credit inquiry that can show up twice against the patient's name. A one-off failure shows as "unavailable", and I accepted that.

For a lender that keeps failing there is a circuit breaker: if 16 of its last 20 attempts failed, it opens for 30 seconds and then lets one probe through. I also wanted a person in the loop, so the backoffice has an on/off switch per lender next to the automatic breaker.

The design estimate said the breaker would almost never trip on Duna by accident, about once in 180,000 windows. It only counted the 500s. A review round noticed that timeouts are failures too: with Duna answering uniformly between 4 and 15 seconds, almost half of its non-500 answers cross the deadline, so its failure rate is about 62%, and a normal window trips the breaker about 7% of the time.

```diagram wide The estimate counted only the 500s; with timeouts counted too, ordinary traffic trips Duna's breaker in about 7% of windows
<svg viewBox="0 0 720 220">
  <title>Duna's breaker odds, before and after counting timeouts</title>
  <text x="8" y="22" class="caps muted">Design estimate</text>
  <text x="8" y="122" class="caps bad">After review</text>
  <edge d="M228 66 H254" class="faint"/>
  <edge d="M466 66 H492" class="faint"/>
  <edge d="M228 166 H254" class="bad" packet="1.8"/>
  <edge d="M466 166 H492" class="bad" packet="1.8" delay="0.9"/>
  <node x="8" y="36" w="220" h="60" icon="warning" label="Only HTTP 500s" sub="failure rate 30%" class="muted"/>
  <node x="258" y="36" w="208" h="60" icon="shield" label="16 of 20 fail" sub="breaker opens 30 s" class="muted"/>
  <node x="496" y="36" w="216" h="60" icon="chart" label="1 in 180,000" sub="windows trip" class="muted"/>
  <node x="8" y="136" w="220" h="60" icon="timer" label="500s and timeouts" sub="failure rate about 62%" class="c3"/>
  <node x="258" y="136" w="208" h="60" icon="shield" label="16 of 20 fail" sub="same rule" class="c3"/>
  <node x="496" y="136" w="216" h="60" icon="chart" label="7% of windows" sub="trip on normal traffic" class="bad"/>
</svg>
```

That one is still open: the threshold needs to change. The breaker also cost me a reversal. The simulator can force outcomes for demos and tests, like "Duna fails" or "none approve", and my first fix made forced attempts respect the breaker. The E2E suite then failed 10 tests, because Duna's breaker had opened from ordinary traffic, so forced scenarios now skip it.

## A second click, a reload, a stalled stream

Every submission carries an `Idempotency-Key`, so a double click or a network retry replays the first answer. A patient is capped at 5 consultations per 24 hours. Two open tabs still make two consultations; dedup was on the table and I left it out.

For the live status I went with Server-Sent Events: the data only flows from the server to the browser, it's plain HTTP and it reconnects by itself, while a WebSocket adds a channel back that nobody uses. Every connection starts listening for changes before it reads and sends the full snapshot, because in the other order a lender answering between the read and the subscription would be missed. Postgres `LISTEN/NOTIFY` only says "re-read", and a re-read every 2 seconds covers a lost notification.

```diagram wide Notifications are only hints to re-read; every connection starts with the whole picture, and polling takes over when the stream stalls
<svg viewBox="0 0 720 340">
  <title>Live status: listen first, then the snapshot, notify as a hint, polling as the fallback</title>
  <edge d="M158 62 H192" class="c3" packet="1.6"/>
  <edge d="M342 62 H376" class="c2" packet="1.6" delay="0.4"/>
  <edge d="M536 62 H570" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M456 136 V98" class="c2 dash"/>
  <edge d="M530 276 H640 V98" class="warn" packet="2" label="GET every 2 s" lx="640" ly="190"/>
  <node x="8" y="30" w="150" h="64" icon="server" label="Lender worker" sub="result + NOTIFY" class="c3"/>
  <node x="196" y="30" w="146" h="64" icon="database" label="Postgres" sub="LISTEN" class="c2"/>
  <node x="380" y="30" w="156" h="64" icon="process" label="API" sub="listens first" class="c2"/>
  <node x="574" y="30" w="138" h="64" icon="browser" label="Screen" sub="via SSE" class="accent"/>
  <node x="380" y="136" w="156" h="56" icon="refresh" label="Re-read" sub="every 2 s" class="c2"/>
  <group x="8" y="226" w="522" h="100" label="Polling when the stream stalls" icon="warning" class="warn"/>
  <node x="24" y="252" w="156" h="56" icon="cross" label="2 failures" sub="in a row" class="warn"/>
  <node x="194" y="252" w="156" h="56" icon="timer" label="No snapshot" sub="within 3 s" class="warn"/>
  <node x="364" y="252" w="156" h="56" icon="clock" label="Still open" sub="2 s after deadline" class="warn"/>
</svg>
```

Honestly, the fallback is the part I'm least proud of, because the README described it before the client had it. A final review on a fresh clone caught that, and I added it with the tests written first: when the stream fails twice in a row or stalls behind a proxy, the page switches to polling, says the live connection is unstable, and drops any answer older than what it already shows.

## Money in cents, the CPF never in the clear

Money is stored as integer cents, and the installment uses the Price formula (the standard fixed-installment amortization in Brazil) with half-up rounding on exact integer math, in one pricing service the worker only calls. The CPF is encrypted with AES-256-GCM, and lookups go through a separate HMAC of it:

```sql
cpf_hmac        bytea    -- deterministic, for lookups
cpf_ciphertext  bytea    -- AES-256-GCM
cpf_key_version smallint
```

The consultation URL is a random id with nothing personal in it. Review agents audited the build adversarially, and the first two rounds failed for good reasons: the public payload exposed the patient's income times ten as the "max approvable amount", the production compose published Postgres on every interface with a literal password, and a partial CPF reached a URL. A later review also caught a local HTTPS setup that exposed the dev server on the Wi-Fi.

## What the green tests didn't see

The first full build passed every test, and when I opened it in the browser the UI was half-baked. The loop of testing by hand, judging and sending feedback took the rest of that day, and it was the longest part of the project. The phone field accepted `00000000000`, Enter did nothing on the form, a reload on step 2 left step 1 empty, the money mask didn't apply while typing, and the calendar dropdowns closed by themselves. I even reversed one of my own design answers there: I had said a reload starts from an empty form, and the signup now keeps a draft per tab for 30 minutes, never with the idempotency key.

I ran the whole build through [EF Harness](/projects/ef-harness), my own plugin for spec-driven work with agents. The agent interviewed me on the design, I made the calls, it wrote, and I reviewed and sent it back. Some of its recommendations I took, like the jobs in the same transaction, no retries and the stream that listens before it sends the snapshot. Others I overruled: TypeBox everywhere instead of zod, the manual switch next to the breaker, and offset pagination instead of keyset, because at this volume keyset was solving a problem nobody had.

## Where it stands

There are 274 unit and integration tests, 93 of them against a real Postgres with no factories (a lint rule makes them create data only through the application's own code), plus 81 browser E2E tests. CI on GitHub Actions has 4 required checks and runs the E2E suite against the same stack that `bun run up` starts on a laptop. The first CI run went red on 3 of the 4 jobs, all of them Linux and Docker details my Windows machine had hidden.

The lenders are simulated behind an adapter interface and called over real HTTP, so a real integration swaps the adapter. There is no public deploy: the deploy command exists and has never run against a server. Duna's breaker threshold is still the open item above, and the backoffice has a single operator whose session can't be revoked before it expires.

## What I'd carry from this one

- When a job has to exist exactly when a row exists, put the queue in the same database as the row.
- A deadline that matters belongs in the database as a job, because a timer in a process dies with it.
- Do the failure math with every way a call can fail. Timeouts are failures, and my estimate was off by four orders of magnitude without them.
- Green tests are where the hand testing starts. The longest part of this build was the loop in the browser.
