---
name: micael-voice
description: Write or edit anything published under Micael Lima's name in his own voice - portfolio case studies (content/projects), project pitches, bio text, LinkedIn posts and comments - including the ```diagram and ```chart visuals of case studies. Use when drafting, rewriting, reviewing or translating such text, or when the user says "write a LinkedIn post", "rewrite this article", "make it sound like me".
---

# Micael's voice

The guide lives in `docs/voice/` in this repository. It is the source of truth; this skill is the
procedure.

## Load first

1. `docs/voice/voice.md`, always: who is talking, his moves, rhythm, hard rules, pt-BR, facts.
2. The playbook for the job: `docs/voice/articles.md` (case studies), `docs/voice/linkedin.md`
   (posts), `docs/voice/visuals.md` (diagrams and charts).
3. When calibrating tone, skim the `corpus/` in Micael's local `professional-career/writing/`
   folder (private, outside this repo; chat with teammates is the most natural
   register; polished LinkedIn sections and READMEs are likely AI-assisted).

## Procedure

1. **Facts before prose.** Start from the case study's fact sheet, if there is one
   (`facts/<slug>.md` in Micael's local `professional-career/writing/` folder, private). List every
   number, date, name and claim the piece will make, and trace
   each to a source: the project repository and its git history, the `docs/` folders of the
   Vituax and Starti projects (his local vituax and starti repositories),
   `content/projects/<slug>.ts`, or Micael. Ask him (ask tool) for anything that can't be traced,
   in one batch. Never round up or upgrade attribution.
2. **Pick the shape** (articles: decision story, investigation, rebuild, build log, two versions)
   and the opening (concrete moment, strong claim, or result first).
3. **Write English first**, in his voice: conclusion first, mechanism one hop at a time, the
   before, what goes away, his trade-off, his mistakes, people by role, dry humor, at most two
   self-asked "Why? Because…" questions.
4. **Visuals** (case studies): 2 to 5, one idea each, from the vocabulary in `visuals.md`. Render
   them (backoffice preview or the dev server) and look at them before moving on.
5. **Adapt pt-BR** from the English: natural Brazilian order, tech terms in English, "a gente",
   same facts, same visuals with translated labels.
6. **Check:** `vp run voice:lint` (or `vpx scripts/voice-lint.ts <file>` for drafts), then reread
   against the hard-rules table in `voice.md` for what a regex can't see: rule of three, landing
   sentences, parallel structures, setup and payoff, parataxis. Read it out loud once.
7. **Learn from corrections.** When Micael corrects a draft, put the lesson into `docs/voice/`
   (the right file, one line) so the next draft starts from it.

## Never

- Publish or post anything yourself.
- Copy private chat content into published text, or into this public repository.
- Put a confidential project's internals in published text: internal service, table, endpoint or
  ticket names, pricing units or prices, customer counts, credential handling. Product and
  company names (Starti, EdgeDNS, Vituax) are fine (see "Confidential work" in `voice.md`).
- Let the two copies of the guide drift: `docs/voice/` here and
  Micael's local `professional-career/writing/` folder get the same change.
