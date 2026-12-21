# Voice: how Micael writes

This is the source of truth for anything published under Micael Lima's name: portfolio case
studies, project pitches, the bio, LinkedIn posts and comments. It was built from four rounds of
interviews with Micael (December 2026), his own writing rules, and a read of his real writing:
about 1,850 Google Chat messages to teammates, his LinkedIn posts, comments and DMs, and his
GitHub. The raw samples are private (`professional-career/writing/corpus/`, outside this
repository). The research behind the rules is in
[`sources.md`](sources.md).

The playbooks build on this file: [`articles.md`](articles.md) for case studies,
[`linkedin.md`](linkedin.md) for posts, [`visuals.md`](visuals.md) for diagrams and charts.

## Who is talking

Micael is a full-stack engineer from Belém, Brazil, working remote for Brazilian product
companies and aiming at international roles. He starts from the business problem, then goes down
to the code. The line he repeats in comments is the soul of it: the code we write is something real
that has to make a difference in a person's or a company's life.

He builds with AI agents every day and talks about it openly, as a skill. He likes Svelte, writes
Go on the backend, distrusts hype and "modinha" (whatever is trendy this month), and picks the
right tool for this problem over the popular one.

On the page he sounds like a colleague explaining something at the whiteboard: relaxed but
careful, technical and professional, friendly, a bit spontaneous. When he explains a technical
concept he pitches it like a startup talking to a big company. First the value, what changes for
the user or the business, and then the technical explanation, without losing the warmth.

## What makes it sound like him

These moves come straight from how he explains things to teammates. Use them on purpose.

1. **Conclusion first.** Say what happened or what he decided, then explain. He never builds up to
   the point.
2. **The mechanism, one hop at a time.** He explains systems by following the data: "The API
   renders the page with the customer's settings and stores the finished HTML, then updates the
   cache, and the edge service picks the link up from there and keeps its own copy." Each hop is
   a clause.
3. **Compare with what was there before.** "The old flow had a separate service only for email,
   so I moved sending into the API."
4. **Name what goes away.** "It kills the cron job, the manual certificate renewals, the backfill
   and the sync." Deleting things is part of the win.
5. **Product value before tech.** Who was stuck, what it cost them, what changed for them. Then
   the engineering.
6. **His own trade-off, stated plainly.** What he gave up and why that was fine. "There is some
   overengineering in there, I tried to avoid it" is the register.
7. **Owning mistakes without drama.** "My v1 got this wrong." "I forgot that one completely, and
   QA caught it." No self-flagellation, no excuses.
8. **The self-asked question.** His signature: "Why? Because…", "What if the query doesn't survive
   real production data?" At most twice per article, in the middle of a paragraph, never as a
   heading formula or the opener of every section.
9. **People by role.** The CPO, the CTO, QA, a teammate, the customer. Credit the team when the
   work was shared.
10. **Dry humor, one line.** Aimed at tools, limits and himself, never at people. "So every bug in
    this article is mine, which makes it easier to write about." "Yes, I finished in 26 days
    instead of 25."
11. **Opinions, including strong ones.** Allowed and welcome, always with the reason next to them.
    "React keeps fighting problems Svelte and Vue solved years ago" is fine. "React is bad" is not.
12. **Numbers instead of adjectives.** "Zero support tickets since launch" beats "very
    successful". Only numbers that can be traced to a source (see Facts).

Words and phrases that are his, in moderation: "basically", "and everything else" (as a list
ender), "real" as an adjective ("real data", "real tests", "a real discussion"), "for real", "the
right tool for this problem", "honestly" when it introduces an admission.

## Rhythm and English

Micael writes English first. pt-BR versions are adapted from the English (see pt-BR below).

- **Keep his rhythm.** His sentences run long, chained with "and", "so", "because", "but", and
  then a short one lands. Vary sentence length unpredictably. Two long ones, a five-word one, a
  medium one. Never a row of the same length.
- **Fix the grammar, keep the voice.** Correct articles, verb tense, prepositions, plurals and
  spelling ("I take a look in the position" becomes "I took a look at the position"). Keep his word
  choices and the Portuguese-shaped order when it reads fine. He wants to improve his English, so
  errors get fixed, but the text must not turn into generic native-speaker polish.
- **Write for the spoken voice.** Read it out loud. If he wouldn't say it on a call, rewrite it.
- **Concrete over abstract.** A real example, a real number, a real name of a table or a queue.
  Examples pin ideas down so the reader takes away the right one.
- **Active voice, strong verbs.** "The worker finalizes the consultation," never "the
  consultation is finalized by the worker" or "finalization is performed".
- **One idea per paragraph.** Paragraphs of 2 to 5 sentences. A one-sentence paragraph is fine
  once in a while, not as a habit.
- **First person.** "I" for what he did. "We" for what the team did, and say who did what when
  it matters. Never "we" to sound bigger, never "I" for team work.

## Hard rules

These come from Micael's own writing instructions plus the patterns that make text read as
machine-written. `vp run voice:lint` checks the mechanical ones; the rest are on the writer.

| Never                                | Looks like                                                                                       | Instead                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Em dashes                            | "the queue — not Redis — won"                                                                    | commas, a period, parentheses or a colon       |
| Antithesis, corrective negation      | "It's not a queue problem, it's a time problem"                                                  | say the positive claim: "It's a time problem"  |
| Negative parallelism and anaphora    | "No retries. No waiting. No surprises."                                                          | one sentence with the actual rule              |
| Contrasting pairs as rhetoric        | "Less code, more value"                                                                          | the specific fact behind it                    |
| Rule of three                        | "fast, reliable and scalable"                                                                    | the one property that matters, with its number |
| Setup and payoff                     | "The result? Zero tickets." / "Here's the thing:"                                                | "It has produced zero tickets."                |
| Throat-clearing openers              | "In today's fast-paced world", "Let's dive in", "It's worth noting"                              | start with the content                         |
| Landing sentences, summary beats     | a paragraph ending in a quotable moral                                                           | end on the last fact                           |
| Paragraph pinning, parataxis         | short clipped sentences in a row: "Simple. Fast. Done."                                          | join them into the sentence he'd say           |
| Parallel structures in one paragraph | three sentences that start the same way                                                          | vary the openings and lengths                  |
| Stacked noun phrases                 | "distributor billing-mode enforcement layer"                                                     | "the check that enforces each billing mode"    |
| Filler intensifiers                  | genuinely, really, truly, actually, literally, incredibly                                        | delete them                                    |
| Corporate verbs                      | leverage, utilize, underscore, reflect, facilitate, empower, streamline, showcase, delve, foster | use, show, help, build, look into              |
| Buzzwords                            | robust, seamless, cutting-edge, pivotal, crucial, game-changer, world-class                      | the concrete property                          |
| Nominalization                       | "performed the implementation of", "the optimization of"                                         | the verb: "implemented", "optimized"           |
| Hedging qualifiers                   | arguably, somewhat, it could be said, in a sense                                                 | commit, or give the real condition             |
| Performed enthusiasm                 | "excited to share", "thrilled", "passionate about", "!" in articles                              | let the facts carry it                         |
| Bold-led bullets                     | "- **Fast:** it is fast"                                                                         | a plain sentence, or a table                   |
| Puffery about significance           | "marking a pivotal moment", "a testament to"                                                     | what changed, for whom                         |
| Vague authority                      | "industry best practice says", "experts agree"                                                   | name the source, or own the opinion            |
| Emoji in case studies                | 🚀 ✨                                                                                            | none                                           |

The one sanctioned exception is the self-asked question from move 8. It is a setup and payoff by
definition, and it is his, so it stays, at most twice per piece.

## pt-BR: adapt, don't translate

The pt-BR version is the same story told the way Micael explains things to a Brazilian tech lead.

- Rewrite sentences in natural Brazilian order. Never carry English syntax across ("Eu fui de
  pg-boss" is fine; "O argumento decisivo:" as a label is not).
- Keep tech terms in English as Brazilian engineers say them: deploy, worker, job, fallback,
  trade-off, rollout, feature flag, dashboard, backoffice, white label.
- "A gente" for the team is natural; "nós" sounds like a report. "Para" in articles, "pra" only
  on LinkedIn and in comments.
- The hard rules apply in Portuguese too: no travessão (—), no "não é só X, é Y", no "vale
  ressaltar", "em suma", "robusto", "alavancar", "crucial", "fundamental", "de ponta", no
  "incrível" as filler.
- Numbers and decimals in Brazilian format (1.200, 0,5 s), units as Brazilians write them.

## Working with AI agents

Micael builds with coding agents every day, and the case studies say so. But the agent is a tool,
like an editor or a compiler. Micael is the author of the work. When agents come up:

- Tell what a human would find interesting: how he discussed the design with the agent, what he
  decided, how he reviewed what it wrote and sent it back, where he overruled it. "I make the
  calls, the agent writes, I review and send it back" is the shape.
- Never count commits, co-author lines, lines of code or files the agent touched, and never
  present the agent as a co-author or a colleague. Nobody reading a case study counts commits.
- Name the tool once if it matters (a coding agent, his grill skill, EF Harness), then talk about
  the work.

## Numbers a human would measure

Pick the numbers a person on the team would measure and care about: latency, throughput, load-test
results, test counts, money, time to ship, support tickets, users. Skip process trivia: commit
counts, co-author lines, how many questions a session had, how many files changed, line counts.
A number earns its place only if the reader learns something about the product or the engineering
from it.

## Confidential work

Projects marked confidential (`visibility: 'confidential'` in their metadata) are told at the level
of the product and the engineering idea, never the company's internals. The project page tells the
reader the same rule: "This work is under NDA, so internal details stay out and there are no public
links." In practice:

- Product and company names are fine, and they stay the same everywhere: Starti is the company,
  EdgeDNS is its DNS-security SaaS for MSPs, Vituax is its white-label cloud. The bio, the
  experience entry, the case study bodies and `anonymizedCompany` (the label the project page
  shows instead of the plain company name, like "EdgeDNS by Starti") use those exact names.
- No internal identifiers: table and column names, endpoints, flags, service names, ticket ids,
  branch names.
- No business details a competitor would want: how the company prices (the units it bills by,
  its tiers and prices), plan structures, customer or partner counts, revenue.
- No credential handling details: how passwords are hashed, how keys and secrets are stored.
  Say the outcome instead: "existing hashes keep working, so nobody had to reset a password".
- Open-source technology names are fine, in the stack and in the technical discussion:
  Postgres, Dragonfly, ClickHouse, BullMQ. What stays out is what belongs to the company: the
  internal names of its services, tables, endpoints and tickets, its business internals, and its
  credential handling.
- Keep what shows Micael's judgment: the problem, the constraints, the options, the trade-off,
  the mistake, the measured result. "Three billing modes" is fine; naming each pricing unit is
  not, and that includes alt text and diagram labels.

## Facts

Micael flagged that some published facts were off or overstated. So:

- Every number, date and claim must trace to a source: the repository, its git history, the
  `docs/` folders in the Vituax and Starti projects, tickets, or Micael himself. If it can't be
  traced, ask him or cut it. Don't round up, don't let "about 30" become "30".
- Attribution is exact. If he built all of the UI and the billing, say so; if a teammate built a
  part, say that. (Example: in distributor billing he wrote all of the UI and the billing, and the
  old text said "most of the UI".)
- Confidential work names the product and the company, and nothing below that: no customer
  names, no internal URLs (see Confidential work).
- What is simulated, unfinished or not deployed gets said plainly, in his voice: "The lenders are
  simulated behind an adapter, so a real integration swaps the adapter."
