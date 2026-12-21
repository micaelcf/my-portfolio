EF Harness is an open-source plugin I built for Claude Code and omp that stops a coding agent from building the wrong thing well. It runs a feature through five stages: the decisions close before any code, every check names the test that proves it, and one hostile audit reads the whole feature before anyone calls it done. On [CliniPay](/projects/clinipay), the first feature run through all five stages, 247 checks got a named proof, and two of three audit rounds failed on real leaks before the third passed. A builder on a real 10-slice feature loads about 4k tokens, down from an estimated 15k.

A coding agent that gets an undecided requirement doesn't stop to ask. It picks something plausible, builds it well, writes tests that agree with its own choice and tells you it's done. The suite is green and the feature still does the wrong thing, because nobody decided what the right thing was, and you find out in review or, worse, from the person using it.

I built EF Harness so this stops happening on my features: it turns the agent's predictable mistakes into gates. I designed the method, made every call and maintain it, and I built it with a coding agent. EF stands for edge-feature, which is a bad name, and now it's the prefix of every command.

## It started as four private commands

In August 2026 I was building a feature at my day job and wanted a better way to deliver features. My flow was already a chain: a Jira issue, a grill session with an open-source interview skill, specs, a discovery pass against the repo, the implementation and a handoff. That week I turned the steps into four private commands in my omp setup and used them on work features and side projects for a month.

On September 9 I sat down to redesign it. I discuss the design with the agent, I decide, it writes, and I review and send it back. The first thing it did was get the pipeline backwards, with the grill as a step inside discovery, when the grill comes first, at product level, before anyone reads a repository. Then it started editing the skills while we were still discussing, so I had it revert everything. Later I rejected its first draft of the implementation stage and pointed it at an open-source skill that already did what I wanted.

My teammates use Claude Code and I use omp, so nothing could depend on an omp-only feature: every stage is a plain slash command plus a skill the model can pick up by itself. It also had to work in any repository, so each repo declares its own test commands and gates in a bindings block in its rulebook, and the harness never invents a command. It went public on September 28 under the MIT license, after I checked that nothing leaked from my employers, and v0.1.0 shipped on October 2.

```diagram wide Two stages run once per feature and three run in every repository, and those three write what they learn back into the RFC and PRD
<svg viewBox="0 0 720 324">
  <title>The five EF stages and the amendment loop</title>
  <edge d="M172 82 H194" class="c2" packet="1.6"/>
  <edge d="M240 112 V224" class="c2" packet="1.6" delay="0.4"/>
  <edge d="M348 260 H370" class="c1" packet="1.6" delay="0.8"/>
  <edge d="M524 260 H546" class="c1" packet="1.6" delay="1.2"/>
  <edge d="M172 260 H194" class="c5 dash"/>
  <edge d="M664 228 V116" class="ok" packet="1.6" delay="1.6"/>
  <edge d="M590 228 V166 H310 V116" class="warn dash" label="amend in place" lx="520" ly="166"/>
  <edge d="M449 228 V166" class="warn dash" head="none"/>
  <edge d="M310 228 V166" class="warn dash" head="none"/>
  <group x="10" y="28" w="350" h="104" label="Once per feature" icon="doc" class="c2"/>
  <node x="22" y="52" w="150" h="60" icon="chat" label="Grill" sub="closes decisions" class="c2"/>
  <node x="198" y="52" w="150" h="60" icon="doc" label="Feature docs" sub="RFC + PRD" class="c2"/>
  <node x="550" y="52" w="160" h="60" icon="rocket" label="Shipped" sub="plus a contract" class="ok"/>
  <group x="10" y="196" w="700" h="116" label="Per target repository" icon="code" class="c1"/>
  <node x="22" y="228" w="150" h="64" icon="list" label="Ready" sub="rulebook, checked" class="c5"/>
  <node x="198" y="228" w="150" h="64" icon="search" label="Discovery" sub="docs vs code" class="c1"/>
  <node x="374" y="228" w="150" h="64" icon="test" label="Implement" sub="checks + proofs" class="c3"/>
  <node x="550" y="228" w="150" h="64" icon="shield" label="Audit" sub="the only gate" class="c4"/>
  <step n="1" x="22" y="52" class="c2"/>
  <step n="2" x="198" y="52" class="c2"/>
  <step n="3" x="198" y="228" class="c1"/>
  <step n="4" x="374" y="228" class="c3"/>
  <step n="5" x="550" y="228" class="c4"/>
</svg>
```

## Every decision carries the condition that reopens it

The grill asks one question at a time. Why not batch them? Because with ten questions on the screen the human starts racing through the list, and I am that human. Each question is grounded in something the agent read, offers 2 to 4 real options with their costs, and comes with a recommendation I can reject.

Every closed decision records its evidence grade, the option that lost, the riskiest assumption and a `Would reopen if` condition. The feature docs (an RFC, a PRD and an index) are written from those records, and a missing value gets asked for, never invented. In each repository, discovery checks every code anchor the docs mention and marks it `VERIFIED`, `MOVED`, `CHANGED` or `FICTION`. When a false anchor matches a decision's reopen condition, the decision reopens on its own stated terms, and nobody has to argue about whether it matters.

Stages 3, 4 and 5 are told to amend the RFC and PRD in place, so the next repository builds against what shipped. That part is only an instruction: nothing fails if an agent skips it, and I left it that way so the audit stays about code.

## Every check names the test that settles it

Before any code, the implement stage writes the checks, and each one names the test whose exit code settles it. The skill refuses a vague check, because a vague check turns into a vague assertion that passes. A sweep then walks 13 requirements nobody writes down, like authorization, idempotency, concurrency and the error contract, and forces an answer for each, even if the answer is "already covered by X". Builders work in parallel slices, with one owner per set of files.

The only gate after the build is the audit. A fresh agent takes the whole feature and assumes it's wrong until the code says otherwise, hunting what a green suite hides, like a test that would still pass if the behaviour reverted. I already had QA inspector agents at work and was tempted to chain them in front of it. I left them out, because their value moved upstream into the sweep, where acting on a finding is cheap, and I left out a jury of agents voting on answers, because I'm the one who decides the product.

## I broke my own "markdown only" rule

v0.1 was markdown only, on purpose. In October I wanted a skill that makes any repo ready for agents, and the rulebook (`AGENTS.md` or `CLAUDE.md`) is exactly the file an agent follows faithfully even when it cites files that moved and rules nothing checks. Prose can't catch that, so I dropped my rule. v0.2 added one zero-dependency Node checker, `ef-check`, that each repo opting in vendors, and one edit hook that runs it after every markdown edit the agent makes, so a broken citation comes back in the same turn that wrote it.

I calibrated it on one of my own projects, a repo with 76 ADRs. The first run failed with 67 errors, most of them old ADRs citing files that later moved, which is normal for a historical record. A three-line allowlist marked the ADRs as records and two files as deleted on purpose, and the 5 errors left were all real.

```diagram wide 67 errors on the first run, 5 after a three-line allowlist, and every one of the five was a real problem
<svg viewBox="0 0 720 300">
  <title>Calibrating ef-check on a repo with 76 ADRs</title>
  <edge d="M160 161 H196" class="c5" packet="1.6"/>
  <edge d="M370 161 C390 161 384 53 404 53" class="ok" packet="2" delay="0.6"/>
  <edge d="M370 161 C390 161 384 107 404 107" class="ok"/>
  <edge d="M370 161 H404" class="ok"/>
  <edge d="M370 161 C390 161 384 215 404 215" class="ok"/>
  <edge d="M370 161 C390 161 384 269 404 269" class="ok"/>
  <node x="10" y="113" w="150" h="96" icon="cross" label="67 errors" sub="first run" class="bad"/>
  <node x="200" y="113" w="170" h="96" icon="filter" label="3-line allowlist" sub="ADRs kept as records" class="c5"/>
  <text x="408" y="18" class="caps ok">5 errors left, all real</text>
  <node x="408" y="30" w="304" h="46" icon="check" label="Stale path in the glossary" sub="the repo's own checker missed it" class="ok"/>
  <node x="408" y="84" w="304" h="46" icon="check" label="A 499-line rulebook" sub="always loaded, the budget is 200" class="ok"/>
  <node x="408" y="138" w="304" h="46" icon="check" label="An invariant with no check" sub="a rule nothing verifies" class="ok"/>
  <node x="408" y="192" w="304" h="46" icon="check" label="CLAUDE.md never loads AGENTS.md" sub="both tools read only CLAUDE.md" class="ok"/>
  <node x="408" y="246" w="304" h="46" icon="check" label="No bindings block" sub="no gates declared" class="ok"/>
</svg>
```

The one that surprised me was about the tools themselves. When `CLAUDE.md` and `AGENTS.md` sit side by side, both Claude Code and omp load only `CLAUDE.md`, so that repo's 491-line `AGENTS.md` was never loaded on its own, and both tools had been ignoring my rulebook. Now a `CLAUDE.md` next to an `AGENTS.md` has to import it.

## Parallel slices: ten builders, one 560-line checklist

With one checklist file per feature, every parallel builder loaded every other slice's checks, the whole contract and the history. I complained that these files were heading to 1,200 lines and wanted to split them by phase. The agent measured it in tokens on a real feature with 10 slices and 60 checks: the 560-line file cost about 15k tokens per builder, and the builder's own checks were between 160 and 580 of those. A split by phase wouldn't fix that, so it proposed a split by reader, and I took it over my own idea.

Each feature folder now has an index, a contract file per topic, a file per slice with what it owns and reads, and an append-only log. The checker guards the split: it fails a duplicated check id, a check without a proof, a `Reads:` target that doesn't exist, or a path with two owners. v0.2.0 shipped on October 21 with that layout as a breaking change.

```chart Estimated on one real checklist with 10 slices and 60 checks, lower is better
title: Tokens a reader loads before starting work
unit: tokens
One file, every builder | 15,300 | bad
Split, a builder | 4,000 | accent
Split, the slice that writes the schema | 7,200
Split, the lead | 1,500
```

## CliniPay, the first full run

The first project I took through all five stages was CliniPay, a pre-approval system where a clinic patient gets financing offers from four simulated lenders, built between October 27 and 30. It ended with 247 checks with named proofs across 13 slices, and the audit failed twice before it passed.

Round 1 found the public page showing the maximum approvable amount, which was the applicant's income times ten, so anyone could work the income out. It also found the production stack publishing Postgres on every network interface. Round 2 found a regression in the fix for that one, a nested variable that older podman-compose versions can't parse, and two fixes that were only partial.

Round 2 also caught the moment I built the reopen condition for. In the grill I had decided on a circuit breaker per lender, with "would reopen if false trips are observed in normal mode". After the round-1 fixes, 10 end-to-end tests failed because one simulated lender's breaker kept opening on ordinary traffic. The audit flagged that the condition had fired: with that lender's real failure rate, 16 or more failures in 20 calls had about a 7% chance, and the RFC had assumed 5.6 in a million. The RFC got corrected, and the threshold came back to me as an open question.

```diagram wide The audit failed twice before it passed, and round 2 is where a recorded decision reopened itself
<svg viewBox="0 0 720 272">
  <title>Three audit rounds on CliniPay</title>
  <edge d="M220 140 H241" class="c4" packet="1.6"/>
  <edge d="M460 140 H481" class="c4" packet="1.6" delay="0.8"/>
  <group x="5" y="26" w="215" h="236" label="Round 1: FAIL" icon="cross" class="bad"/>
  <node x="15" y="52" w="195" h="58" icon="eye" label="Income leaked" sub="income × 10, in public" class="bad"/>
  <node x="15" y="122" w="195" h="58" icon="database" label="Database exposed" sub="on every interface" class="bad"/>
  <group x="245" y="26" w="215" h="236" label="Round 2: FAIL" icon="cross" class="bad"/>
  <node x="255" y="52" w="195" h="58" icon="bug" label="Fix regressed" sub="breaks podman-compose" class="bad"/>
  <node x="255" y="122" w="195" h="58" icon="warning" label="Partial fixes" sub="2 of 11 findings" class="warn"/>
  <node x="255" y="192" w="195" h="58" icon="refresh" label="Decision reopened" sub="breaker trips on normal" class="accent"/>
  <group x="485" y="26" w="215" h="236" label="Round 3: PASS" icon="check" class="ok"/>
  <node x="495" y="52" w="195" h="58" icon="check" label="All fixed" sub="last two right after" class="ok"/>
  <node x="495" y="192" w="195" h="58" icon="doc" label="RFC corrected" sub="threshold back to me" class="ok"/>
  <edge d="M450 221 H491" class="accent dash"/>
</svg>
```

## Where it is now

v0.3.0 shipped on November 9 with `/ef:to-jira`, which drafts a small set of product-level Jira issues from a feature and pushes them through my own Jira tools only after I approve. I've used it on real work tickets since November 16. Building it also found a bug between two of my own stages: feature docs told repos to add a `language:` key, and `ef-check` rejected it.

Adoption is small, 5 stars and no forks. The real user so far is me, with about 30 features run through it across my repos. The token savings are an estimate from one checklist, the 67-to-5 calibration ran once on one repo, and `ef-check` checks the structure of a rulebook and a checklist, never whether a feature is correct.

## Inspirations

EF Harness adapts ideas from these open-source skills and templates:

- [grill-me](https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me) and [prototype](https://github.com/mattpocock/skills/tree/main/skills/engineering/prototype) by Matt Pocock
- [tlc-implement](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28development%29/tlc-implement), [the-jury](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28decision-making%29/the-jury) and [create-rfc](https://github.com/tech-leads-club/agent-skills/tree/main/packages/skills-catalog/skills/%28creation%29/create-rfc) from Tech Leads Club's agent-skills
- [write-prd](https://github.com/phuryn/pm-skills/blob/main/pm-execution/commands/write-prd.md) from Paweł Huryn's pm-skills, and the [Product Compass PRD template](https://www.productcompass.pm/p/prd-template)

## What I'd carry over

- Write down what would reopen each decision while you make it. On CliniPay that condition fired for real and pointed at the exact decision to revisit.
- Give one hostile reviewer the whole feature, and never let a builder verify its own slice. Both failing rounds caught things the green suite was hiding.
- Write deterministic code only where prose keeps failing. A rulebook citing a moved file is a case prose can't win, and the rest of the harness is still markdown.
