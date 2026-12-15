## Context

The product is a DNS-security SaaS sold through MSPs. Some partners wanted more than managing their own clients. They wanted to resell it under their own brand, to accounts of their own, at their own prices.

The platform had no way to express that. Accounts were flat, a partner field existed only as a label, and billing knew a single unit: the device. So every reseller deal went through our support team, a spreadsheet and an invoice typed by hand.

I owned the feature end to end. I ran the product discovery with the CPO and stakeholders from sales, customer success and finance, then wrote the RFC and the PRD, designed the data model and built the API and most of the UI.

## The problem

A reseller is a business sitting between us and its customers. That one sentence breaks a lot of assumptions.

- Two billing relationships have to coexist. We bill the distributor, and the distributor bills its accounts. Each side sees only the money it owns.
- Distributors sell in different units. One charges per device, another per client, a third per network access point, and a hybrid distributor does all three at once.
- A distributor needs quotas to hand out, a white label its accounts inherit, and a way to step into an account to help (impersonation). Every one of those actions has to be audited.

The QA test plan I wrote for it opens with the line that set the bar: failures here leak money.

## Key decisions in v1

**One price engine for three units.** The existing engine walked incremental price tiers and applied prepaid packages, for devices only. I weighed three parallel sets of price tables against a generic rewrite of the core. I ended up generalizing the same walk to clients and access points, discriminated by a billing mode on the pricing table, so the invariant everyone already trusted stayed intact.

**Two-level invoices.** We send a distributor one consolidated invoice per period, with one line-item group per billing mode: three for a hybrid distributor, one for a fixed one. The distributor sends each of its accounts an individual invoice in that account's own mode. Totals are per perspective and never summed across modes, because devices plus access points is a number nobody can explain.

**Fixed or hybrid is a one-way door.** The mode is chosen at onboarding. A fixed distributor can become hybrid, but going back is blocked, since it would strand accounts already billed in other modes.

**A distributor can only deny what we allow.** Distributors build their own plan catalog, and each feature carries a flag that says whether it can be resold. For feature restrictions I chose to make the existing table polymorphic (exactly one of two plan columns filled) over adding a sibling table. It's a thin join table and the middleware check stayed trivial. I wrote down the trigger that would make me undo it: recurring bugs in the constraint.

**Assumptions with owners and kill switches.** The RFC listed 22 assumptions, each with an owner, a confidence level and the event that would invalidate it. It went through three iterations in two weeks, absorbing personalized onboarding proposals, the distributor plan catalog and the hybrid billing view before implementation started.

## Dogfooding, then 44 decisions

v1 shipped in May 2026. Using it ourselves surfaced five problems I didn't like:

1. The platform owner wasn't in the model. Use cases carried admin-only branches for our own case.
2. Enforcement didn't know billing modes. Request limits were global, so a hybrid distributor had no limit per mode.
3. Labels mixed account scope with distributor scope, and the form that promotes an account to distributor had a back-button bug.
4. Requests for more quota arrived over WhatsApp and were applied by hand, with no audit trail.
5. Admins had to impersonate a distributor just to inspect its account tree.

So I ran a structured design session for v1.3 and closed 44 decisions, branch by branch, from schema to UX. The ones that shaped it:

- **The golden isolation rule.** A distributor never sees the billing or the accounts of another distributor. Only super-admins bypass it.
- **The session reversed itself, on purpose.** Early on I swapped the global request cap for a cap per mode. Forty questions later I dropped that too: a request limit is always per unit (from the plan, with an optional override per account), and the total is derived. Two stored limits would have been two sources of truth.
- **Each group walks its own tiers.** A hybrid distributor's own usage and its resold usage are separate groups. Prepaid packages cover own usage first, then the resold group, and each group walks its own price tiers. That lets the deal for own use differ from the deal for resale.
- **Quota requests live in the product.** An account asks for more, the parent approves it in an inbox, and the change goes through the normal update path with an audit entry.
- **Closed means frozen.** A distributor close cascades into the consolidated invoice plus every active account's invoice, in one transaction. Each closed invoice renders from its frozen snapshot, never from a live recompute.

```text
platform
└─ distributor (fixed | hybrid)   1 consolidated invoice per period
   ├─ own usage                   walks its own plan's tiers
   └─ accounts                    1 invoice each, in its own mode
                                  device | client | access point
```

## Result

| Before                                             | After                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| Resellers handled through support and spreadsheets | Distributors onboard, set prices and bill accounts in the product |
| Invoices for resale typed by hand                  | Two-level invoices closed by the platform, frozen at close        |
| Quota increases over chat, no trail                | In-app requests with approval and an audit log                    |

- The reseller channel is open, and manual invoicing is gone.
- The billing screens show where every cent comes from: a consumption timeline, the price tier you're in, what your packages cover, cost per client and a projection for the cycle. Since launch they've produced zero support tickets and one minor bug, already fixed.
- v1 shipped in May 2026 and v1.3 in July 2026, across API and app.

## What I'd keep

- Write assumptions down with what would kill them. When dogfooding proved some of them wrong, I knew exactly which decisions to reopen.
- A bill should explain itself. If someone needs support to understand an invoice, the invoice is the bug.
