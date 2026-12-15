## Context

I review a lot of code, across two products and two teams. Some merge requests touched hundreds of files: one I reviewed had 254, generated files included. A human pass over a diff that size misses bugs that only show up in context. A naive AI pass buries you in noise.

Nobody asked me to build anything here. I built a review pipeline because I needed one, and kept refining it until it reached its fourth major version.

## The problem

My early versions mixed two questions into a single score: is this finding real, and does it matter? Everything under one threshold got cut, so valid low-severity suggestions disappeared along with the noise. A correct readability fix never stood a chance next to a blocker.

The second problem was grounding. A diff alone can't tell you whether a new route skips an authorization check that every sibling route performs. You have to open the source and follow the call chain.

## How it works

11 stages in 6 phases. Fast, cheap agents fetch and gate. Capable agents analyze. Every agent is read-only, working in detached worktrees at the head of the branch.

1. **Triage.** Read the request, then check eligibility. Closed, draft, automated, trivial or already reviewed means stop.
2. **Context.** Gather metadata and commit SHAs, the diff, the linked issue with its acceptance criteria, the relevant `CLAUDE.md` files and my list of known false positives.
3. **Analysis.** Six agents read the change in parallel, one per vertical. Then their findings get merged and deduplicated, keeping the strongest evidence for each point.
4. **Filtering.** One agent scores confidence from 0 to 100 for every finding in a single batched pass. Each finding survives only if it clears the threshold for its label.
5. **Verification.** Open the real files at head, check the code, fix line numbers and confirm every suggestion is a clean drop-in. Whatever doesn't hold gets dropped. Then re-check eligibility, since the merge request may have merged or changed while the analysis ran.
6. **Delivery.** Write the review (verdict, alignment with the issue, labeled findings, what was done well), then offer to post each finding as an inline comment.

The six verticals are correctness, security and data exposure, design and over-engineering, conventions, alignment with the issue, and readability. Each one has an explicit list of what to flag and what to ignore. The ignore lists matter as much as the check lists: they keep a vertical from flagging what a linter catches, a pre-existing bug on an untouched line or a threat that needs implausible preconditions.

## Key decisions

**Confidence is scored apart from severity.** Confidence answers one question: is this real? The label answers the other: how much does it matter? A finding appears when its confidence clears the threshold for its label, and the thresholds are asymmetric on purpose:

| Label      | Appears at confidence |
| ---------- | --------------------: |
| blocker    |                  ≥ 50 |
| question   |                  ≥ 60 |
| issue      |                  ≥ 70 |
| suggestion |                  ≥ 80 |
| nitpick    |                  ≥ 85 |
| praise     |                  ≥ 90 |

Missing a blocker is expensive, so a blocker surfaces with less certainty. A nitpick has to be nearly certain, because a wrong nitpick costs a reviewer's trust and buys nothing.

**Grounded on five sources.** The diff and the source files, the linked issue, the versioned `CLAUDE.md` conventions, git history (blame and log, to catch regressions) and a local list of false positives. The first four are things every teammate shares, so anyone running it on a clean checkout gets the same behavior. The false-positive list is the only personal state, and it lives in a gitignored folder.

**A false-positive list that learns.** When I dismiss a finding as intentional, the pipeline records the pattern and why it's fine. On the next run, every agent receives it as an extra "ignore".

**Conventional Comments as the output format.** Labels map one to one onto the posted comments, and a discrete fix ships as a suggestion block the author can apply in one click. The bar for every finding: a teammate should be glad to receive it.

## Result

- About 117 reviews across two products and two teams.
- It caught an access-control defect before merge: a report endpoint that ignored per-client access scope. The pipeline flagged it as a blocker at confidence 92 after verifying it at the source, and the fix landed before release.
- Other blockers it surfaced include pages that bounced users to an error because their role lacked one read permission, and a migration edited in place after it had already been applied.
- Reviews arrive as one file per merge request, and the same findings can turn into inline comments without being rewritten.

## What I'd keep

- Precision beats recall when a human reads every line. A short list of real findings gets acted on. A long list gets skimmed.
- Keep "is it real?" and "does it matter?" as separate scores. Merging them throws away the cheap, correct fixes.
- Verify at the source before saying anything. The diff is where a finding starts, and the source file is where it gets confirmed.
