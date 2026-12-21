I built an AI code review pipeline for Starti's products, EdgeDNS and Vituax among them, that hands teammates only the findings worth their time. It runs 11 steps in six phases: six agents read a merge request in parallel, one per vertical (correctness, security, design, conventions, fit with the Jira issue and readability), and a gate keeps a finding only when its confidence clears the bar for its severity, from 50 for a blocker to 85 for a nitpick. Over eight measured runs it kept 67 of 202 raised findings, and on a 254-file merge request it caught report endpoints that let a user restricted to a few clients read every client's reports.

One merge request I reviewed in July touched 254 files, generated code included. Somewhere in the middle, a set of report endpoints ignored which clients a user was allowed to see, so a user restricted to a few clients could read the reports of every client in the account. A tired human skims past that in a diff that size, and a naive AI pass finds it too, buried under a pile of comments nobody wants to read.

I review merge requests from several teammates across three of Starti's products: EdgeDNS, a network-security product and Vituax. Nobody asked me to build a review pipeline. I started it on my own in May 2026, I've run it on more than 130 reviews since then (re-reviews included), and in July I showed it to my teammates, who picked it up. This is mostly the story of v4, the version where I stopped asking one score to answer two questions.

## One score was doing two jobs

Up to v3, the pipeline had five agents split by where they looked: the repo's CLAUDE.md conventions, a bug scan over the diff, git history, comments on earlier merge requests and comments in the code. Each finding then got its own scoring agent, a number from 0 to 100, and anything under 80 was cut. Low severity was dropped from the report entirely.

That one number was answering two questions: is this finding real, and does it matter? The rubric itself scored a real but minor finding at 50, so a correct readability fix died at the cutoff together with the false positives. Security was out of scope unless the repo's rules asked for it, nothing looked at the Jira issue, and the bug scan was told to stay on the diff. A diff alone can't tell you whether a new route skips an authorization check that every sibling route performs. It also wrote its scratch files to `/tmp`, which my Windows machine doesn't have.

## Ten requirements, then six verticals

On July 24 I sat down to fix it. I wrote ten requirements for the next version, from explicit do and don't checks to the exact code to change, and the one I cared about most: a teammate should be glad to receive every comment. I had the agent audit v3 against that list, we went through the gaps one by one, and v4 was running three days later.

The biggest change is how the work is split. v4 has six review agents, one per vertical instead of one per source: correctness, security and data exposure, design and complexity, the repo's conventions, fit with the Jira issue, and readability. Each vertical comes with a list of what to flag and what to ignore, and the six read the change in parallel. The agent that read comments on earlier merge requests went away, because it almost never found anything.

Counted end to end, the skill runs 11 steps in six phases. Triage stops early when the merge request is closed, a draft, trivial or already reviewed, and context gathers the diff, the Jira issue, the CLAUDE.md rules and the known false positives. Then the six agents read in parallel, and their findings get merged and deduplicated. One scorer grades the whole list, the gate filters it, and every survivor gets checked against the real source before the pipeline confirms the merge request didn't change during the run. The last two steps write the review and offer to post it.

```diagram wide v4 in six phases and 11 steps: six vertical agents read the change in parallel, and one gate decides what survives
<svg viewBox="0 0 720 340">
  <title>The v4 review pipeline, from triage to delivery</title>
  <edge d="M83 96 V146" class="c1" packet="1.6"/>
  <edge d="M158 178 H176" class="c1" packet="1.6" delay="0.4"/>
  <edge d="M484 52 H504" class="accent" packet="1.6" delay="0.8"/>
  <edge d="M610 80 V96" class="accent"/>
  <edge d="M610 156 V172" class="accent"/>
  <edge d="M610 232 V248" class="accent" packet="1.6" delay="1.2"/>
  <node x="8" y="40" w="150" h="56" icon="filter" label="Triage" sub="stop if not ready" class="c1"/>
  <node x="8" y="150" w="150" h="56" icon="search" label="Context" sub="diff, issue, rules" class="c1"/>
  <group x="180" y="24" w="304" h="268" label="Six verticals in parallel" icon="robot" class="c2"/>
  <node x="192" y="56" w="134" h="56" icon="bug" label="Correctness" sub="logic, errors" class="c2"/>
  <node x="338" y="56" w="134" h="56" icon="shield" label="Security" sub="data exposure" class="c4"/>
  <node x="192" y="136" w="134" h="56" icon="layers" label="Design" sub="complexity" class="c2"/>
  <node x="338" y="136" w="134" h="56" icon="list" label="Conventions" sub="repo rules" class="c2"/>
  <node x="192" y="216" w="134" h="56" icon="check" label="Issue fit" sub="acceptance" class="c2"/>
  <node x="338" y="216" w="134" h="56" icon="eye" label="Readability" sub="names, clarity" class="c2"/>
  <node x="508" y="24" w="204" h="56" icon="merge" label="Consolidate" sub="merge, dedupe" class="c3"/>
  <node x="508" y="100" w="204" h="56" icon="filter" label="Score and gate" sub="one call, bar per label" class="accent"/>
  <node x="508" y="176" w="204" h="56" icon="search" label="Verify at source" sub="real files at head" class="ok"/>
  <node x="508" y="252" w="204" h="56" icon="chat" label="Deliver" sub="review and comments" class="c5"/>
  <step n="1" x="22" y="40" class="c1"/>
  <step n="2" x="22" y="150" class="c1"/>
  <step n="3" x="470" y="24" class="c2"/>
  <step n="4" x="522" y="100"/>
  <step n="5" x="522" y="176" class="ok"/>
  <step n="6" x="522" y="252" class="c5"/>
  <text x="360" y="332" class="sm mid muted">Fast agents run triage and context; review agents read the change. Every agent is read-only.</text>
</svg>
```

Since November the skill runs with written specs and a few Python scripts around it, and each agent gets a detached worktree at the head of every branch the task touches, so one review follows one Jira task across several merge requests and repos. And one scorer gets the whole list in a single call, where v3 spawned an agent per finding.

## Confidence and severity, scored apart

The scorer now answers only one question, is this real, from 0 to 100, after opening the cited file at head. The label answers the other one. A finding reaches the report when its confidence clears the bar for its label, and the bars are asymmetric on purpose.

```diagram wide The bar depends on the cost of being wrong: a blocker needs 50, a nitpick needs 85
<svg viewBox="0 0 720 296">
  <title>Confidence each label needs to appear in a review</title>
  <text x="8" y="24" class="caps muted">Label</text>
  <text x="160" y="24" class="caps muted">Confidence needed to appear</text>
  <text x="592" y="24" class="sm mid muted">v3: one cut at 80</text>
  <rect x="160" y="40" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="78" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="116" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="154" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="192" width="540" height="24" rx="6" class="zone"/>
  <rect x="160" y="230" width="540" height="24" rx="6" class="zone"/>
  <rect x="430" y="40" width="108" height="24" rx="6" class="fill c2"/>
  <rect x="538" y="40" width="162" height="24" rx="6" class="fill bad"/>
  <rect x="484" y="78" width="216" height="24" rx="6" class="fill c2"/>
  <rect x="538" y="116" width="162" height="24" rx="6" class="fill c3"/>
  <rect x="592" y="154" width="108" height="24" rx="6" class="fill c1"/>
  <rect x="619" y="192" width="81" height="24" rx="6" class="fill c5"/>
  <rect x="646" y="230" width="54" height="24" rx="6" class="fill ok"/>
  <text x="8" y="57" class="b bad">blocker</text>
  <text x="8" y="95" class="b c2">question</text>
  <text x="8" y="133" class="b c3">issue</text>
  <text x="8" y="171" class="b c1">suggestion</text>
  <text x="8" y="209" class="b c5">nitpick</text>
  <text x="8" y="247" class="b ok">praise</text>
  <text x="424" y="57" class="sm b end">50</text>
  <text x="484" y="57" class="sm mid c2">as a question</text>
  <text x="646" y="57" class="sm mid bad">blocker</text>
  <text x="478" y="95" class="sm b end">60</text>
  <text x="532" y="133" class="sm b end">70</text>
  <text x="586" y="171" class="sm b end">80</text>
  <text x="613" y="209" class="sm b end">85</text>
  <text x="640" y="247" class="sm b end">90</text>
  <line x1="592" y1="32" x2="592" y2="262" class="dash muted"/>
  <text x="160" y="284" class="sm muted">0</text>
  <text x="430" y="284" class="sm mid muted">50</text>
  <text x="700" y="284" class="sm end muted">100</text>
</svg>
```

Missing a blocker is expensive, so a blocker surfaces at 50. A wrong nitpick costs the reviewer's credibility and buys nothing, so a nitpick needs 85, stricter than v3's flat 80. A blocker between 50 and 69 goes out as a question with the severity attached, so an uncertain blocker reaches the author as a question instead of an accusation. The first numbers came out of the session with the agent and I kept them, and five months later they haven't moved.

## What the gate does on real runs

I counted eight round-one runs of v4, on EdgeDNS and Vituax. The six agents raised 202 findings, deduplication merged them into 162, the confidence gate let 69 through, and verification at the source dropped two more.

```chart Two out of three findings never reach a teammate, and almost all of the cutting happens at the gate
title: Findings at each stage, 8 runs of v4
unit: findings
Raised by the six agents | 202
After deduplication | 162 | c3
Past the confidence gate | 69 | accent
Kept after verification | 67 | ok
```

I expected verification to be the strict step, and it dropped only two. The reason is that the scorer already opens the source before it gives a number, so most of the checking happens there. The gate is picky in the right places: all 4 blockers passed, and only 13 of 54 nitpicks did. And 22 of the 69 survivors had confidence under 80, so v3's flat cutoff would have thrown away about a third of what survived.

## The blocker at confidence 92

Back to the 254 files. That merge request was in the first batch v4 reviewed, on July 27. The security agent found that the report endpoints received only the account, and the report code then resolved every client of that account. The permission check looked at the role, never at the client scope. The scorer verified it at the source and gave it 92.

```diagram wide The leak and the fix: the client scope now travels with the request, and a client outside it doesn't exist as far as the caller knows
<svg viewBox="0 0 720 280">
  <title>Report endpoints before and after the access-control fix</title>
  <text x="8" y="24" class="caps bad">Before the review</text>
  <text x="8" y="146" class="caps ok">After the fix</text>
  <edge d="M178 66 H218" class="c1" packet="1.6"/>
  <edge d="M442 66 H486" class="bad" packet="1.6" delay="0.5"/>
  <edge d="M178 196 H218" class="c1" packet="1.6" delay="0.8"/>
  <edge d="M442 196 C466 196 466 175 486 175" class="ok" packet="1.6" delay="1.2"/>
  <edge d="M442 196 C466 196 466 241 486 241" class="warn"/>
  <node x="8" y="36" w="170" h="60" icon="user" label="Restricted user" sub="sees 2 clients" class="c1"/>
  <node x="222" y="36" w="220" h="60" icon="chart" label="Report endpoints" sub="receive only the account" class="c2"/>
  <node x="490" y="36" w="222" h="60" icon="warning" label="Every client" sub="in the account" class="bad"/>
  <node x="8" y="166" w="170" h="60" icon="user" label="Restricted user" sub="sees 2 clients" class="c1"/>
  <node x="222" y="166" w="220" h="60" icon="lock" label="Report endpoints" sub="the scope travels along" class="c2"/>
  <node x="490" y="150" w="222" h="50" icon="check" label="Allowed clients" sub="only the 2 it can see" class="ok"/>
  <node x="490" y="216" w="222" h="50" icon="eye" label="Any other client" sub="answers 404" class="warn"/>
</svg>
```

I posted only that blocker. The pipeline had 14 other findings on that merge request, and they stayed in my report, because a 254-file change with one security hole needs the author looking at the hole. The author pushed the fix a week later: the scope travels with the request in fields a client can't set, restricted users get only their allowed clients, and a client outside the scope answers 404 instead of 403, so nobody learns it exists. The re-review that same day marked the blocker resolved, and the fix shipped in the September release.

The re-review also accepted something it shouldn't have. The PDF export still rendered with full access hardcoded, and the re-review called that correct. I had already pinned the requester's access on exports in my own branch, the [scheduled reports](/projects/reports-read-model), which reused the same report code, and the author tightened it two weeks later. So the pipeline missed one hole, and I had closed it by hand.

## I still decide what gets posted

The pipeline writes the review and offers to post each finding as an inline comment with its Conventional Comments label (issue, suggestion, nitpick and the rest), plus a suggestion block the author applies in one click when the fix is small. I pick what goes out. On another merge request in that first batch, the pipeline checked a route over shared templates with no authorization, decided it was safe because those templates are global, and left it as a question at 70. I posted it as a blocking issue anyway, because security comes first and every route should check access the same way.

Since November I comment only blockers and issues, and a task with neither gets approved and moved to QA. Re-reviews got their own spec too: round two flags only what the new commits introduced or left unfixed, and checks every claim in the author's reply. On a DNS resolver change in August, round one found that a transient database failure became a cached filtering bypass for every client of a profile. Round two found both blockers fixed and the same bug still open one query earlier: the fix closed the door the bug came in through and left the one next to it open.

## Two calls I reversed

In June I set the pipeline to skip merge requests with conflicts, since that code would change anyway. In August a teammate argued we should review them too, and I asked the agent to help me gather the arguments for why that was wrong. In September I reversed it: every pending review, conflicts included, one at a time on the full pipeline. The teammate won that one.

The other reversal was against my own docs. My feature folders have RFCs and PRDs that make great grounding, but that's my local workflow, and my teammates don't read or maintain them. A teammate running the pipeline on a clean checkout would get a different review than I do, so I took them out. It reads only what everyone shares: the diff and the source, the Jira issue, the versioned CLAUDE.md rules and git history. The one personal piece, a list of false positives every agent skips, lives in a gitignored folder, and honestly I've used it on one repo so far.

## How I worked with the agent

I wrote the requirements and made the calls. The agent audited v3, drafted v4 and the specs, and writes each review, and I read every report before anything reaches a teammate. The overrides are in this article: my docs out of the grounding, the "safe" finding posted as blocking, the 14 findings that stayed in my report.

## Where it falls short

Reviews never build or run the code. The pipeline assumes CI runs the linters and the tests, and the repos I review have no CI pipeline at all, so nothing builds them before a human does. Depth costs tokens too: in November I asked for a quick review because I was running out of them. And the more than 130 reviews include re-reviews and older reports from before v4.

## What I'd carry to the next one

- Score "is it real" apart from "does it matter". Under one cutoff, the 22 survivors under 80 would have been cut.
- Set each bar by the cost of being wrong: 50 for a blocker, 85 for a nitpick.
- Post less than the pipeline finds. One comment on a 254-file change got fixed in a week.
- Ground the review only on what the whole team shares, so a teammate's clean checkout gets the same review I get.
