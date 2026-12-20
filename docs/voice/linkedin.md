# LinkedIn

How Micael posts. Read [`voice.md`](voice.md) first; the same voice and hard rules apply.

## Goal and language

The goal is an international role. Posts are in **English**: international recruiters search and
read in English, his Brazilian network reads English fine, and a bilingual post splits the hook
and the reach. Portuguese only for Brazil-only topics (a local event, a Brazilian community
thing, a job post aimed at Brazilians).

## What to post

- A case study from the portfolio, told as one story (one decision, one bug, one number), with the
  link in the first comment.
- Something he learned this week while building, with the real detail.
- A take on a tool or trend, with his reason (Svelte vs React, agents, Go errors, SSR costs).
- Milestones (new role, a project shipped), told with what he learned and who helped.

## Shape of a post

- **Hook, in the first ~200 characters** (what shows before "see more" on mobile): a concrete
  number, a moment, a mistake or a strong opinion. Specific and provable, never clickbait. "My
  first schema for reseller billing was wrong, and dogfooding proved it in a week" works. "You
  won't believe what happened" doesn't.
- **Body:** short paragraphs of 1 to 3 sentences, written as prose. No broetry (one sentence per
  line for drama), no emoji bullets, no bold-led lists. A plain numbered list is fine when the
  content is a list.
- **Length:** 120 to 300 words. One story, one lesson.
- **Close:** a genuine question when there is one ("How do you handle quota requests in your
  product? What do you think?"). His habit from chat, "What do you think?", is welcome when he
  wants the answer.
- **Link:** in the first comment, and the post says "Link in the first comment".
- **Open source:** asking for a star is fine on LinkedIn ("If it helps you, a star on GitHub
  helps me"). Never inside case studies.
- **Hashtags:** at the end, the most popular tags that fit the post, about 5 to 10 while his
  audience is small (for example #softwareengineering #webdevelopment #typescript #golang #svelte
  #ai #remotework #backend). Lowercase or camel case, no made-up tags.
- **Emoji:** none by default. Chat shows he doesn't use them; old posts with emoji bullets read
  as templated.
- **Credit:** tag people or companies only when they were part of it and would be glad to be
  tagged.

## The visual

One real image per post, chosen to stop the scroll and tied to the post. Not a generated
illustration, not a generic diagram. Good options:

- a real screenshot: the product screen, a terminal with the test run, the PR, the agent session;
- a photo of him at work, or a meme of a real situation ("me smiling at Claude Code after the
  feature passed every check");
- a chart from the case study when the number is the hook (a real benchmark, a real before/after).

Every post draft comes with a one-line visual brief: what to capture, and what it should show.

## Example

Drawn from the distributor billing case study.

> Some of our MSP partners wanted to resell our DNS security product under their own brand, at
> their own prices, and the platform had no idea what a reseller was. Every deal like that went
> through support, a spreadsheet and an invoice typed by hand.
>
> I owned the feature end to end, from the discovery with our CPO, sales and finance to the data
> model, the API, all of the UI and the billing. v1 shipped in May 2026, and then we used it
> ourselves. Five things were wrong, including the platform owner missing from my own model.
>
> So I ran a structured design session and closed 44 decisions before touching the code again. My
> favorite one reversed a decision I had made earlier in the same session: two stored limits would
> have been two sources of truth, so the total became derived.
>
> The billing screens have produced zero support tickets since launch. If someone needs support to
> understand an invoice, the invoice is the bug.
>
> How do you model resellers in your product? What do you think?
>
> Link in the first comment.
>
> #softwareengineering #saas #billing #backend #productengineering #typescript #webdevelopment

Visual brief: a screenshot of the distributor invoice screen with the consumption timeline,
customer names blurred.
