Crash Game is a multiplayer casino game I built alone in five days with coding agents, where players have to trust two things: the crash point wasn't picked after the bets came in, and the balance is right after every bet and every win. The server commits to each round's seed with a SHA-256 hash before betting opens, and any player can recompute a past round's crash point in the browser after the reveal. The wallet takes bets and wins through a transactional outbox and an inbox keyed by message id, so a message delivered twice moves money once. It runs locally with one command, isn't deployed, and has 197 unit tests.

In each round, everyone bets during a short window, a multiplier starts climbing from 1.00x, and each player cashes out whenever they want. At some point the round crashes, and whoever is still in loses the bet.

I built it alone in five days in May 2026, with coding agents doing most of the typing, and came back two days later to refactor the API client. The game engine, the wallet, the frontend, the infra and every decision about how they talk are mine. Going back through the code to write this page, I found gaps I had missed, so the end of it is the list of what I'd fix next.

## How a round runs

The rules of the build were short. Money is integer cents and never a float, a bet goes from 1.00 to 1,000.00, the WebSocket only talks from server to client, and the whole stack comes up with `bun run docker:up`, identity provider included. The shape was fixed too: two NestJS services, games and wallets, behind Kong, with RabbitMQ between them and a Postgres database for each one.

A round has three phases. Betting lasts 10 seconds, the multiplier flies until the crash point, and 3 seconds later a new round opens. Each phase sends the browsers one event, and most of this article is about what goes in those events.

```diagram wide Each phase sends one event: the commitment before the bets, the formula when it flies, the seed after the crash
<svg viewBox="0 0 720 310">
  <title>The round lifecycle and what each phase tells the browsers</title>
  <edge d="M164 90 H192" packet="1.6"/>
  <edge d="M352 90 H380" packet="1.6" delay="0.5"/>
  <edge d="M540 90 H568" packet="1.6" delay="1"/>
  <edge d="M642 40 V16 H86 V36" class="dash" label="new seed, new commitment" lx="364" ly="16"/>
  <edge d="M86 140 V226" class="c1" packet="2" label="commitment" lx="86" ly="183"/>
  <edge d="M274 140 V226" class="c1" packet="2" delay="0.6" label="start time + k" lx="274" ly="183"/>
  <edge d="M462 140 V226" class="c1" packet="2" delay="1.2" label="seed + crash point" lx="462" ly="183"/>
  <node x="8" y="40" w="156" h="100" icon="lock" label="Betting" sub="10 s" class="c3"/>
  <node x="196" y="40" w="156" h="100" icon="rocket" label="Flying" sub="until the crash point" class="accent"/>
  <node x="384" y="40" w="156" h="100" icon="fire" label="Crashed" sub="seed revealed" class="bad"/>
  <node x="572" y="40" w="140" h="100" icon="timer" label="Next round" sub="after 3 s" class="muted"/>
  <step n="1" x="22" y="40" class="c3"/>
  <step n="2" x="210" y="40"/>
  <step n="3" x="398" y="40" class="bad"/>
  <step n="4" x="586" y="40" class="muted"/>
  <node x="8" y="230" w="532" h="64" icon="browser" label="Every browser" sub="draws the curve on its own clock and can check the round after the crash" class="c1"/>
</svg>
```

## Commit-reveal: the crash point exists before the first bet

Before betting opens, the games service draws a random 32-byte server seed and publishes only its SHA-256 hash, the commitment. Players bet with the commitment on screen, so the server can't swap the seed later without the hash giving it away. After the crash it reveals the seed, and the crash point comes out of an HMAC of it:

```ts
const h = parseInt(hmacSha256(serverSeed, clientSeed).slice(0, 13), 16); // 52 bits
const crash = Math.max(1, Math.floor((100 * 2 ** 52 - h) / (2 ** 52 - h)) / 100);
```

That's the standard formula crash games publish, and I used it as it is. The house edge lives inside it: about 1% of rounds crash at 1.00x, and for higher cash-out targets the edge gets close to 1%. A verify page takes any past round's revealed seed and recomputes its crash point in the browser with WebCrypto. Unit tests check the formula against 10 precomputed crash points from 1.00x to 100x and check that the instant-bust rate over 5,000 seeds stays between 0.5% and 2%.

```chart Half the rounds reach 2x and about one in a hundred reaches 100x, and the formula sets that before anyone bets
title: Chance that a round reaches the multiplier
unit: %
1.01x | 99
1.5x | 66.4
2x | 49.7 | accent
10x | 9.9
100x | 0.99
```

My design went one step further than what shipped. I wanted the seeds to come from a SHA-256 chain consumed backwards, so a player could check that every future seed was fixed from the start, and the generator is there with its tests passing. Production never got wired to it. Each round still uses an independent random seed, and the server keeps that seed only in memory until the reveal, so a restart in the middle of a round loses it.

## A transactional outbox, because money crosses the network twice

Every bet debits a wallet that lives in the other service, and every win credits it. The obvious way is to update the row and then publish the event. Why doesn't that hold? Because if the process dies between the two, the row changed and the event never left. Acknowledging on receipt has the mirror problem: a message delivered twice gets applied twice, and on a wallet that's a double debit.

So both services write their events to a transactional outbox, in the same Postgres transaction as the state change. A relay polls the outbox every 500 ms and publishes up to 100 events per batch, with the outbox row id as the message id. On the receiving side, an inbox records each message id inside the business transaction, so a second delivery finds its id already there and does nothing, even when it's the relay publishing again after a crash.

```diagram wide The bet and the debit each commit together with their event, and a repeated message stops at the inbox
<svg viewBox="0 0 720 330">
  <title>A bet going from games to wallets and back through outbox, RabbitMQ and inbox</title>
  <edge d="M96 150 C110 150 106 88 120 88" class="c1" packet="2"/>
  <edge d="M312 88 C334 88 330 140 346 140" class="c1" packet="2" delay="0.5"/>
  <edge d="M452 140 C470 140 466 88 486 88" class="c1" packet="2" delay="1"/>
  <edge d="M595 120 V198" class="c2" packet="2" delay="1.5"/>
  <edge d="M486 232 C466 232 470 180 454 180" class="c2" packet="2" delay="2"/>
  <edge d="M346 180 C330 180 330 232 314 232" class="c2" packet="2" delay="2.5"/>
  <edge d="M122 232 C106 232 110 190 98 190" class="accent"/>
  <node x="8" y="112" w="88" h="96" icon="user" label="Player" sub="browser" class="muted"/>
  <group x="112" y="28" w="210" h="264" label="games" icon="server" class="c1"/>
  <node x="122" y="56" w="190" h="64" icon="database" label="Save bet PENDING" sub="+ bet.placed, one TX" class="c1"/>
  <node x="122" y="200" w="190" h="64" icon="check" label="Confirm the bet" sub="after the inbox check" class="c1"/>
  <node x="348" y="112" w="104" h="96" icon="send" label="RabbitMQ" sub="topic exchange" class="c3"/>
  <group x="478" y="28" w="234" h="264" label="wallets" icon="wallet" class="c2"/>
  <node x="488" y="56" w="214" h="64" icon="inbox" label="Inbox check" sub="seen this id? do nothing" class="c2"/>
  <node x="488" y="200" w="214" h="64" icon="coin" label="Debit the wallet" sub="+ wallet.debited, one TX" class="c2"/>
  <step n="1" x="122" y="56" class="c1"/>
  <step n="2" x="488" y="56" class="c2"/>
  <step n="3" x="488" y="200" class="c2"/>
  <step n="4" x="122" y="200" class="c1"/>
  <text x="360" y="318" class="sm mid muted">Each relay polls its outbox every 500 ms, 100 events per batch, and sends the row id as the message id.</text>
</svg>
```

A failed debit writes `wallet.debit_failed` instead, and games cancels the bet. A cash-out runs the same path backwards with a credit. With two relays at 500 ms, a bet confirms in about a second, inside a 10-second window. Balances are BIGINT cents and all the arithmetic is native BigInt: the payout is the bet times the multiplier in integer hundredths, divided by 100. The only float is the `Math.exp` behind the multiplier, floored to hundredths before it touches money.

One rule I had to decide in the middle of the build: what happens when `wallet.debited` arrives after the round already crashed? The money moved, so the bet stays confirmed and only its owner sees a warning.

## The bug my own tests hid

Bets stayed PENDING forever. The wallets service dropped the bet id between `bet.placed` and `wallet.debited`, so games looked up a bet with an undefined id, found nothing and never confirmed it. The games E2E suite was green the whole time, because it didn't run the wallets service: it published a fake `wallet.debited` with the right bet id already inside. I only saw it by playing the game in the real frontend.

```diagram wide The suite faked the other service, so it tested my fake: the real wallets service dropped the bet id
<svg viewBox="0 0 720 300">
  <title>Before and after the bet id fix</title>
  <text x="8" y="24" class="caps muted">games E2E suite</text>
  <text x="8" y="120" class="caps bad">real app, before the fix</text>
  <text x="8" y="216" class="caps ok">real app, after the fix</text>
  <edge d="M220 62 H252" class="warn"/>
  <edge d="M466 62 H498" class="warn"/>
  <edge d="M220 158 H252" class="bad" packet="1.6"/>
  <edge d="M466 158 H498" class="bad" packet="1.6" delay="0.8"/>
  <edge d="M220 254 H252" class="ok" packet="1.6"/>
  <edge d="M466 254 H498" class="ok" packet="1.6" delay="0.8"/>
  <node x="8" y="34" w="212" h="56" icon="test" label="Fake wallet.debited" sub="published by the test" class="warn"/>
  <node x="254" y="34" w="212" h="56" icon="inbox" label="games consumes it" sub="bet id is right there" class="warn"/>
  <node x="500" y="34" w="212" h="56" icon="check" label="Bet confirmed" sub="suite goes green" class="warn"/>
  <node x="8" y="130" w="212" h="56" icon="wallet" label="wallets debits" sub="drops the bet id" class="bad"/>
  <node x="254" y="130" w="212" h="56" icon="search" label="games looks it up" sub="id: undefined" class="bad"/>
  <node x="500" y="130" w="212" h="56" icon="clock" label="Bet stays PENDING" sub="wallet already debited" class="bad"/>
  <node x="8" y="226" w="212" h="56" icon="wallet" label="Bet id in the debit" sub="through the command" class="ok"/>
  <node x="254" y="226" w="212" h="56" icon="send" label="wallet.debited" sub="carries the bet id" class="ok"/>
  <node x="500" y="226" w="212" h="56" icon="check" label="Bet confirmed" sub="with the right id" class="ok"/>
</svg>
```

The fix passes the bet id through the debit command into both result events, and wallets now rejects a `bet.placed` without one. The test that would have caught it is written and skipped: both services declare inbox and outbox tables with the same names, and MikroORM v7 refuses to boot the two apps in one process. Each service's E2E suite runs against real Postgres and RabbitMQ and fakes the other service's events, which is exactly where this bug was living.

## Each browser draws its own curve

Streaming the multiplier frame by frame ties the animation to network jitter and render timing. The server sends `round.started` once, with the start time and a growth rate k of 0.06 per second, and each browser draws `m(t) = e^(k·t)` with `requestAnimationFrame` on its own clock. At that rate 2x comes at 11.6 seconds and 10x at 38.4. A browser that joins mid-flight asks for the current round and projects from the same two values.

There are no correction ticks, so a browser with a skewed clock draws a shifted curve. I accepted that because the server never trusts the browser: a cash-out is priced on the server's clock, capped at the crash point.

## Logto, Kong and four reversals

I picked Logto over Keycloak for its management API: `docker:up` seeds the app, the API resource and a demo player, and writes the app id into the frontend config. Kong does routing, CORS, a 120-requests-per-minute limit per IP and the Socket.IO proxy, so the gateway is the only way in. It doesn't check tokens; each service validates the JWT signature against Logto's keys. Grafana boots with a dashboard for return to player, bet rate, WebSocket latency and outbox lag.

I changed my mind four times along the way. Express became Fastify mid-build. Testcontainers gave way to shared Postgres and RabbitMQ from compose, so the suites stopped booting a database for every spec file. For the leaderboard I broke my own "prefer the QueryBuilder" rule and wrote raw SQL, because MikroORM v7 rejected ordering by a select alias. And on the refactor day, Orval started generating the frontend's TanStack Query hooks from each service's OpenAPI spec, because my hand-written HTTP contracts kept drifting from the backend.

## How I worked with the agents

I split the work between a backend agent and a frontend agent, which coordinated through change-request documents I reviewed, the way two teammates hand work over. I wrote the plan for each phase and locked the decisions in it, kept a list of things they weren't allowed to reopen (Logto over Keycloak, no JWT plugin in Kong), made TDD the rule for money, use cases and the seed math, and ran every commit myself. The PENDING bug got past all their tests, and I only caught it by playing the game.

## What I'd fix next

- The auth guards still accept an `x-mock-user-id` header I added for E2E tests, and Kong doesn't strip it, so anyone going through the gateway can act as any user. This is the first fix, together with checking the token's audience and issuer, which today go unchecked.
- The consumers never acknowledge messages. The inbox keeps the money right, but the queues hold every message and a consumer restart replays all of them. The dead-letter exchange has no queue bound to it, so a failed message disappears.
- The hash chain isn't wired, and the verify page shows the commitment without hashing the revealed seed against it. Today a player has to run SHA-256 by hand to close the loop.
- CI is red. The pipeline runs lint, type checks and unit tests on every push and has failed since May 19, and its logs expired before I looked. The 197 unit tests pass locally.
- Smaller ones: nothing in the database stops two bets from the same player in one round, the leaderboard sorts winnings as text (so 9.00 can rank above 100.00), and a bet confirmed after the crash never gets settled as lost.

There's also no load test yet.

## What I'd keep

- When money crosses a service boundary, commit the event with the change and dedupe by message id on the other side, using the outbox row id as that message id.
- Send the formula once and let the browser draw, as long as the server prices the cash-out.
- An E2E test that fakes the neighbouring service tests the fake. Either boot the real one or write down which bug you aren't catching.
- Provable fairness counts only when the page does the check for the player, the commitment included.
