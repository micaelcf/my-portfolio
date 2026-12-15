## Context

A Brazilian white-label cloud bills MSPs for the VMs their clients run. Usage is metered daily and the invoice closes on day 1. MSPs then bill their own clients, sometimes through the platform itself.

The billing engine carried two years of money rules. The new panel being built on top of it had no billing screens at all. My first task was that billing area: the cycle page, the invoice list and the API behind them. It grew into the billing model itself.

## The problem

Before drawing a single screen, I checked the claims the screens would depend on. Six backend claims in the plan turned out to be false, and the rest of the ground shifted with them.

- **Frozen invoices weren't frozen.** The snapshot of a closed invoice was a JSON blob that kept the float drift along with the value. The issuer, the billed-to party and the base prices were still resolved live on every render. An MSP rebrand rewrote the issuer on its entire invoice history.
- **The headline number didn't exist.** The prototype's "this month" total came from a stale field, and two backend services disagreed on whether "this month" meant accrued so far or projected to month end.
- **Real and hypothetical money got summed.** A "decision impact" view added what was actually charged to what would have been charged. The result reconciled with nothing.

## Key decisions

**Nothing is computed client-side.** Every number, series, aggregate, sort, filter and page comes from the server, with money as decimal strings. The browser formats amounts. It never does arithmetic on them.

**Emit both totals.** The API returns the accrued total and the projected total as separate, labeled fields, so a screen never has to guess which one it's showing.

**Frozen means frozen.** When a month closes, issuer, billed-to and prices are frozen into real columns. I backfilled the archive with a provenance stamp, so an old invoice tells you where its values came from. A closed month is untouchable.

**Charged and estimated live apart.** The contract splits `charged` from `estimated`, and the UI keeps them visually apart too. Nobody can add a real amount to a counterfactual one by accident.

## Resource pools, designed twice

Then came resource pools: an MSP commits to a block of vCPU, RAM and disk at a negotiated monthly price, and its VMs draw from it.

I'd designed them like a mobile data plan. The system would fill the pool automatically, no VM would belong to it, and anything over the ceiling would be billed on top. It was elegant on paper. Then I sat down with the stakeholder and threw most of that out.

Automatic fill had a cost I'd underrated: once usage crossed the ceiling, every VM was partly covered and partly charged on the same day. Nobody could answer the one question an MSP asks, "what does this VM cost me?". The second round closed 18 decisions and corrected 13 things in my first design:

- A VM joins a pool explicitly, when it's created, and the MSP can move it later. Joining is optional.
- A VM that doesn't fit is refused, on create and on resize. Each VM is either covered or not, whole.
- A pool can be limited to some regions. It never expires. It ends only when canceled, at the end of the billing month.
- Six global float prices gave way to a versioned, append-only pricing table and versioned commercial terms per account, both managed from a new backoffice for any MSP.

The invoice reads as a waterfall, and every pool step only appears for an MSP that actually has a pool:

```text
  gross usage
- covered by the pool
+ pool price
+ usage outside the pool
= total (never below the minimum commitment; the winner is labeled)
```

## The bug I found on the way

While grilling the pool rules, I read how the engine priced a single day. A VM resized several times in one day was billed at its last size of the day. Scale up at 00:05, scale down at 23:55, and the whole day cost the small size. It under-charged, anyone could game it, and it hit every MSP, pool or not.

I pulled it out of the pool work into its own bug ticket and shipped it first. A day is now billed at its sustained peak, and a size only counts after it stays up for at least 1 hour, so a mistake undone in minutes costs nothing. Before shipping, I ran the new rule against a production backup and confirmed it didn't change any invoice that was already closed.

## Result

- Billing shipped across two repositories: 10 endpoints plus 4 action endpoints, 4 screens, 40+ components and 524 i18n keys in 3 languages.
- It went out in the September 2026 release with pools included. An MSP discount applied on the gross amount followed in October.
- The older panel kept working, thanks to a written backward-compatibility contract and a small patch on its side.
- Before the first deploy, I wrote a production risk register with a 10-point pre-flight gate and 7 incident playbooks.

## What I'd keep

- **Verify the claims before the screens.** Each of those six false claims would have shipped a wrong number to a paying customer.
- **Let the people who sell the product break your model early.** My data-plan pools were elegant, and they couldn't answer the only question MSPs ask.
- **Money bugs get their own ticket.** Isolating the daily-peak fix let it ship on its own and get reviewed for exactly what it was.
