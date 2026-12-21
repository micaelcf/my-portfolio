# Case studies

How to write a project page on micaelcf.tech. Read [`voice.md`](voice.md) first; this file only
adds what is specific to case studies.

## Who reads them, and what each needs

- **International hiring managers and recruiters.** In the first screen: what the product is, who
  it was for, what Micael owned, and one result. They decide in 30 seconds whether to keep reading.
- **Brazilian tech leads, CTOs and CPOs.** The business problem, the trade-offs, how he worked
  with product and the team.
- **Engineers.** The real mechanism: the data model, the race, the query plan, the failure mode,
  with code or a diagram when it explains faster than prose.

A case study shows judgment: why he chose one thing over another under real constraints, what it
cost, and what happened after.

## Where things live

- `content/projects/<slug>.ts`: title, pitch, role, period, stack, metrics, cover, gallery, and
  the search snippet (`metaTitle`, `metaDescription`).
- `content/projects/<slug>.en.md` and `<slug>.pt-BR.md`: the body. English is written first.
- The backoffice edits the same fields (`/admin/projects/<id>`), with the Markdown editor's
  toolbar for visuals. `scripts/content-import.ts` loads `content/` into an empty database.

## The pitch, the role and the metrics

- **Pitch:** one sentence, the product value in plain words. Who gets what. No stack names unless
  the stack is the point. No buzzwords.
- **Role:** what he owned, precisely ("Solo build: product, architecture, API and UI", or "Owned
  the feature end to end, with two engineers on the API").
- **Metrics:** up to four, each traceable, each a number a person on the team would measure
  (tickets, latency, throughput, load tests, money, time, tests), labeled in plain words. Never
  process trivia like commits or question counts (see "Numbers a human would measure" in
  `voice.md`).
- **Meta title and description:** what a search result shows. The title fits in 60 characters
  and ends in " · Micael Lima"; the description runs 120 to 160 characters, says what the
  product does for whom, and carries a number when the page has one. Both locales, same voice
  rules.

## Shape: free, per article

There is no fixed skeleton. Pick the shape the story has:

| Shape          | Fits when                                              | Example                             |
| -------------- | ------------------------------------------------------ | ----------------------------------- |
| Decision story | the interesting part is a fork in the road             | queues in Postgres instead of Redis |
| Investigation  | something was slow or broken and he found out why      | the N+1 behind the reports          |
| Rebuild        | an old system was replaced, before and after matter    | the legacy API rewrite              |
| Build log      | the timeline and the pivots are the story              | a 30-hour solo build                |
| Two versions   | v1 shipped, real use proved parts wrong, v2 fixed them | distributor billing, v1 to v1.3     |

Headings are written for this article and say something: "The deadline is a job too", "Redis was
the obvious pick", "Forty questions later I reversed it". Never the generic set (Context, The
problem, Key decisions, Result, What I'd keep) as a template. One or two headings name the
technique itself ("Materialized views by time grain", "A job table with leases"), so a reader
scanning for it finds it; never a question just to look like a search query.

### Opening

Vary it. Three good ways in:

- a concrete moment: who was stuck and what it cost ("Every month end, someone typed the reseller
  invoices by hand.");
- a strong claim he can back up ("Redis was the obvious pick. I didn't take it.");
- the result first, then how he got there.

Whatever the way in, the first paragraph answers the whole page on its own in 60 to 120 words: the
problem, the technique, the measured result, and the product or company it was for. Search engines
and AI answers quote that paragraph alone, so it can't lean on the title. The second says what
Micael owned. When the text names another case study, link it (`/projects/<slug>`, and
`/pt/projects/<slug>` in pt-BR).

### Middle

- Explain the hard part before the solution. The reader needs to feel why the easy answer fails.
- For each decision: what he chose, what he weighed it against, why, and what he accepted as the
  cost. A table works for 3 or more options.
- Show the mechanism with a visual (see below) or a short code block, only when the code is the
  point: a schema, a constraint, a query, a config.
- Tell what went wrong. Dead ends, a v1 decision reversed, a bug QA found, a number that
  surprised him. These are the parts readers remember and the parts that sound human.
- Building with AI agents: say it openly, as a skill, in a few human sentences. How he discussed
  the design with the agent, what he decided, how he reviewed its work and sent it back, where he
  overruled it. No commit counts, no co-author lines; the agent is a tool and he is the author
  (see "Working with AI agents" in `voice.md`).
- Confidential projects name the product (EdgeDNS, Vituax) and stay at the product and
  engineering level, with no internal names or business details (see "Confidential work" in
  `voice.md`).

### Ending

A short closing section with a heading of its own, 2 to 4 takeaways he would carry to the next
project, phrased for this article. Each one is specific enough to be wrong. Honest limits go
before it (what is simulated, not deployed, still rough). No moral-of-the-story last line.

## Length and density

About 1,200 to 1,600 words of prose in English, plus the visuals. Length is earned by mechanism,
decisions and story, never by padding. Visuals carry structure, so the prose doesn't have to
describe boxes and arrows. (The distributor billing pilot came out at about 1,900 words and
Micael asked to trim it by a fifth.)

- Paragraphs: 2 to 5 sentences.
- Define a term on first use (MSP, CPF, idempotency key) in a few words, then use the same name
  every time. One name per concept across the article, the diagrams and the metrics.
- Lists for things that are a list (steps, options, failure modes). A list of full sentences is
  fine; bullets that open with a bold label are not.
- Tables for comparisons and before/after.

## Visuals

Every case study gets 2 to 5 visuals, made with the `diagram` and `chart` blocks described in
[`visuals.md`](visuals.md). Rules of thumb:

- One idea per visual, placed right after the paragraph that sets it up.
- The caption says the takeaway ("The deadline is a job, so it survives a restart"), not
  "Diagram of the system".
- The text around it still makes sense without it, for screen readers and for skimmers.
- Draw what prose is bad at: flows, timing, state, before/after, numbers to compare.

## Before publishing

1. Every number and claim checked against its source; unknowns asked or cut (see Facts in
   `voice.md`).
2. `vp run voice:lint` passes for both locales.
3. Read it out loud once. Anything he wouldn't say on a call gets rewritten.
4. The first screen answers: what, for whom, his role, one result.
5. Each visual opens in the viewer (click) and reads in both themes.
6. The pt-BR version is adapted, not translated, and keeps the same facts and visuals with
   translated labels.
