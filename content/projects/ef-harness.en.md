## Why I built it

AI coding agents are fast. They're also confidently wrong in very predictable ways.

Hand one an undecided requirement and it picks something plausible, builds it well, writes tests that agree with it, and tells you it's done. The suite is green. The feature still does the wrong thing, because nobody decided what the right thing was.

I kept hitting this on real features, so I built EF Harness: an open-source plugin for Claude Code and omp that turns those failure modes into gates. The agent's mistakes show up early and in writing, while they're still cheap to fix.

## The problem, concrete

These are the failures I saw again and again:

| What goes wrong                                                    | Why it happens                                          |
| ------------------------------------------------------------------ | ------------------------------------------------------- |
| The agent builds an **undecided** requirement with full confidence | Nobody forced the decision, so the agent filled the gap |
| The spec is wrong about the code, and nobody notices until review  | Specs get written before anyone looks at the repo       |
| "All tests pass" and the feature is still broken                   | The tests were written by reading the implementation    |
| The agent says it's done and checks its own work                   | The author of a change shares its blind spots           |
| The agent follows `AGENTS.md` faithfully, and `AGENTS.md` is wrong | It cites files that moved and rules nothing checks      |
| 10 parallel builders each load the whole plan                      | One growing checklist, paid for by every slice          |

## What I did: 5 stages, each one a gate

1. **Grill.** A one-question-at-a-time interview. Every decision is recorded with its evidence grade, the option that lost, the riskiest assumption and the exact condition that would reopen it.
2. **Feature docs.** The RFC, PRD and index are written _from_ those decisions. A missing value gets asked for, never invented.
3. **Discovery.** Every code anchor the docs mention is checked against the real repo and marked `VERIFIED`, `MOVED`, `CHANGED` or `FICTION`. Then the contract is written into files that parallel builders can read.
4. **Implement.** Checks and their proofs are fixed before any code. Builders work in parallel slices, one owner per file set.
5. **Audit.** A fresh reviewer takes the whole feature and assumes it's wrong until the code says otherwise.

The RFC and PRD get amended in place by stages 3, 4 and 5, so the next repo reads what actually shipped.

## The decisions that shaped it

### One question at a time

Batch 10 questions and the human starts racing through the list. So the grill asks one, grounds it in something it read, offers 2 to 4 real options with their costs and makes a recommendation.

The `Would reopen if` field is what makes discovery self-correcting. If an anchor comes back `FICTION` and matches that condition, the decision reopens on its own stated terms. Nobody has to argue about whether it matters.

### Every check names its proof

A check in stage 4 has to name the specific test whose exit code settles it. "The suite is green" doesn't qualify. A vague check becomes a vague assertion that passes, so the skill refuses to write one.

Before building, a sweep walks 13 requirements nobody writes down (authorization, idempotency, concurrency, the error contract, data lifecycle and more) and forces an answer for each. "Already covered by X" is a fine answer. Silence isn't.

### One audit gate, and it's adversarial

I considered putting a verification agent at every stage: convention inspectors, spec-completeness checkers. I dropped them. Their value moved upstream into the sweep, where acting on a finding is cheap.

What's left is a single audit that hunts the defects a green suite hides: a test that would still pass if the behaviour reverted, a destructive default on an omitted field, nil versus empty. Builders never verify themselves.

I also left out a jury of agents voting on answers. Parallel readers help where they see differently (scouts with different critical lenses), and the human stays the one who decides the product.

### Deterministic code only where it beats prose

Version 0.1 was markdown only. In 0.2 I added exactly one executable: `ef-check`, a zero-dependency Node script each repo vendors. It has 7 deterministic gates for the rulebook (anchors, commands, budget, routing, checks, single-source, bindings) plus a feature gate for checklists.

It runs in CI and, through a hook, after every markdown edit the agent makes. A broken citation comes back in the same turn that wrote it. No MCP servers, no model calls, no network.

> [!NOTE]
> On a real repo with 76 ADRs, the first run reported 67 errors. After a 3-line allowlist marking ADRs as historical records, 5 remained, and all 5 were true: a stale path, a 499-line always-loaded rulebook, an invariant with no check, a `CLAUDE.md` that never loaded its `AGENTS.md`, and no bindings block.

### Split the checklist by who reads it

With one checklist file, every parallel builder paid for every other slice's checks, the whole contract and the history. On a real feature with 10 slices and 60 checks, that was 15k tokens per builder, and only a few hundred were its own.

So the checklist is split by reader:

```text
.ef/<feature>/
  checks.md               the index: requirements, slice table, contract table
  contract/<topic>.md     the contract, one file per topic
  slices/S<n>-<slug>.md   Owns:, Reads:, its checks and their proofs
  verification.md         sweep and coverage, kept whole for the auditor
  log.md                  append-only history
```

A builder now loads about 4k tokens. The split is only safe because it's checked: the feature gate fails a duplicated id, a check without a proof, a `Reads:` target that doesn't exist, or a path with two owners.

### Your stack, declared once

Nothing in the plugin hardcodes a command. Each repo declares its gates, test runner and conventions in a bindings block in `AGENTS.md`. Where the block is missing, the plugin proposes gates from the task runner and CI and asks. A proof that can't run is worse than no proof.

## Result

I used it end to end on CliniPay, a multi-lender pre-approval system I built in about 30 hours.

|                          | CliniPay              |
| ------------------------ | --------------------- |
| Decisions recorded       | 95 (47 made by me)    |
| Checks with named proofs | 247                   |
| Adversarial audits       | 3: FAIL → FAIL → PASS |

The 2 failing audits were the point. They caught data leaks and a dev server exposed on the network before I called the work done.

EF Harness is MIT licensed and at v0.3.0, after 3 releases between October and November 2026. The same tree installs as a Claude Code plugin and an omp plugin, hooks included.

## What I'd keep

- An undecided requirement is the most expensive bug there is, and it never shows up in code review. Close decisions before code.
- An agent shouldn't grade its own homework. One fresh, hostile reviewer beats many friendly ones.
- Write deterministic checks only where prose keeps failing, and keep everything else readable.
