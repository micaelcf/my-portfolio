## Context

Crash is a simple multiplayer casino game. Everyone bets, a multiplier climbs from 1.00x, and you cash out before the round crashes. Cash out a millisecond late and the house keeps your bet.

Simple to play, hard to build right. A player has to trust two things: the crash point wasn't picked after the bets came in, and the money is always correct. I built the whole thing solo in a week, with 110 commits between May 15 and May 22, 2026.

## The problem, concrete

- **Fairness has to be provable** by the player, for any past round, without trusting the server.
- **The wallet lives in its own service.** Every bet debits it and every win credits it across a network hop, and messages get lost or delivered twice. The wallet can never double-debit or lose a credit.
- **The curve has to look smooth** on every client at once, even with WebSocket jitter and a busy main thread.
- **Anyone should be able to run it** with one command, including the identity provider.

## What I did, and why

### Provably fair: a hash chain plus commit and reveal

Round seeds come from a SHA-256 chain built backwards from a random terminal seed. Before betting opens, the server publishes the round's commitment, `sha256(serverSeed)`. After the crash it reveals the seed, and anyone can check it against the commitment.

The crash point itself is derived from an HMAC, with a 1% house edge:

```ts
const h = parseInt(hmacSha256(serverSeed, clientSeed).slice(0, 13), 16); // 52 bits
const crash = Math.max(1, Math.floor((100 * 2 ** 52 - h) / (2 ** 52 - h)) / 100);
```

The UI has a verify panel and a "show me the math" popover, so a player can recompute any past round in the browser. A unit test reproduces the hash chain end to end and recomputes a known crash point from its seeds.

### Outbox and inbox, so the wallet never double-debits

The naive option is to update the row and then publish. If the process dies between the two, the row changed and the message never went out. Acknowledging on receipt has the mirror problem: a redelivered message gets applied twice.

So both services use a **transactional outbox**: the event is committed in the same Postgres transaction as the state change, and a relay drains the outbox into RabbitMQ. On the consuming side, an **inbox** records every message ID inside the business transaction, so a duplicate delivery is a no-op. Failed messages land in a dead-letter exchange.

A bet goes through it like this:

1. The games service saves the bet as `PENDING` with a `bet.placed` event, in one transaction.
2. The wallets service consumes it, checks the inbox, debits and writes `wallet.debited` to its own outbox.
3. Games consumes that, checks its inbox and confirms the bet. A failed debit cancels it instead.

It's more moving parts than ack-on-receive. For money, I'll take them. The cross-service path runs in E2E tests against a real RabbitMQ and Postgres through Testcontainers.

### Money as BIGINT cents

There's no floating point anywhere on the money path. Wallets store `BIGINT` cents and do arithmetic with big.js, and formatting only happens at the very edge of the UI.

### The multiplier is projected on the client

Streaming every multiplier tick over WebSocket ties the animation to network jitter, GC pauses and React's render cadence.

Instead, the server emits `round.started` once with a start time and a growth rate `k`. Each client draws the curve with `requestAnimationFrame` and its local clock, using `m(t) = e^(k·Δt)`. A periodic `round.tick` re-anchors drift, and `round.crashed` carries the exact final value with the verification payload. A client joining mid-flight recovers the right multiplier without waiting for a tick. The tradeoff: a badly skewed clock drifts a little between ticks.

### Auth at the gateway

Kong sits in front of both services and validates the JWT against the identity provider's JWKS before forwarding anything, with rate limiting at 120 requests per minute. For OIDC (auth code with PKCE) I picked Logto over Keycloak: a cleaner management API and a seedable bootstrap. Swapping providers is a config change, since only the public discovery contract is pinned.

### The backend owns the contract

NestJS DTOs generate an OpenAPI spec per service, and Orval turns it into typed TanStack Query hooks for the frontend. Adding a field is one backend change plus `bun run codegen`. Socket.IO payloads aren't described by OpenAPI, so they live in a small hand-written contracts package.

### Observability from the first boot

Prometheus scrapes both services, and Grafana boots with a dashboard already provisioned: return to player, bet volume, WebSocket latency and outbox publish lag.

## Result

- 2 NestJS services on Fastify, a TanStack Start frontend, Kong, Logto, RabbitMQ, Postgres, Prometheus and Grafana, all started by `bun run docker:up`. It also seeds Logto with the app, the API resource and a demo player.
- 43 spec and test files: round lifecycle, cashout math, provably fair determinism, credit and debit paths, the idempotent consumer and the cross-service flow.
- Deterministic E2E scenarios from a precomputed seed table, like a round that crashes at exactly 1.50x.
- CI on GitHub Actions running lint, type checks and unit tests on every push.
- Live bets feed, round history, a 24h and 7d leaderboard, and 2 browser windows staying in sync on the same round.

It runs locally. There's no public deployment.

## What I'd keep

- If money crosses a service boundary, the outbox and the inbox aren't optional.
- Send the formula once and let the client do the math. Ticks are only there to fix drift.
- Make fairness something a player can check in the browser, for any round.
