# ADR-0017: Admit students through a waiting room service

## Status

Accepted

## Context

When a registration round opens, 20,000 students arrive, 90 % in the first 60 s, and [product](../core/product.md) admits them through a waiting room. Under ADR-0016, one submission claims a student's chosen sections, and submissions to a popular section queue for its row lock ([ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md)). Without a gate, seats go to whoever retries most.

Constraints:

- Settings come from a round's versioned configuration (ADR-0015).
- Tenants stay apart in data and load (CORE-11, CORE-04), and the hot path follows CORE-14.

Predictions:

- Assumption: students join as the countdown ends, so 10,000 joins may come in one second. Spread over 5 seconds, they are 2,000 per second.
- Assumption: showing a position within 2 s, the target, takes one read per waiting student per second. That is 20,000 reads per second, 77 times the gateway's 259 holds per second in [ADR-0011](0011-use-k6-for-load-tests.md).
- Assumption: a student stays about 3 minutes after admission, so admitting N per second keeps about 180 × N inside.

k6 checks them by ramping joins and reads until p99 passes 300 ms.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| Owner | A new `waiting-room-service`: no service owns the queue (CORE-16), and its reads stay off the submissions database | `seat-inventory-service`: one database for reads and submissions; the gateway: no state |
| Store | PostgreSQL, as every service | Redis: new infrastructure before a measurement shows PostgreSQL short |
| Order | A draw among the joins of the first seconds, then arrival order | Arrival order alone: half a second of network costs thousands of places, and joins queue for one counter; a draw for all: coming early gains nothing |
| Limits | M students inside and N admitted per second | N alone: slow submissions pile students up inside; M alone: an empty round admits M in one second |
| Position | The client subtracts the round's shared mark from its number, again after `Retry-After` | Server-sent events: 20,000 connections through the gateway |
| Proof of admission | An admission ticket: a JWT that the waiting room signs and the gateway checks | A claim in the student ticket: issued before waiting; asking the waiting room per submission: a call on the hot path |
| Partial success | The admission goes on, so the student fixes the rest | Ending it: the student queues again for the missing sections |
| Absent student | Loses an unclaimed turn after a claim window, and the place of a closed page after one minute | Keeping both until expiry: idle places; freeing at once: a reload loses the turn; heartbeats: far more requests |

## Decision

Run `waiting-room-service` on port 8085 with its own PostgreSQL database, every table carrying `tenant_id` under ADR-0015's row-level security.

Settings:

- Project each round's configuration and student list from their owner's events (CORE-10).
- Read per round the opening time, draw window, M, N, claim window, admission length, and wait before joining again. Assumption: 5 seconds, 2 minutes, 10 minutes and no wait are fair defaults.
- M or N may be unlimited; with both, a join admits at once. Defaults are the highest keeping submission p99 under 300 ms in k6.

Joining:

- Before the opening time, answer with that time and no number.
- From then, keep one join and one number per student, whatever the requests, tabs or reloads. The software development kit (SDK) joins at a random moment of the draw window.
- When the window closes, number its students once, at random. Every second after, number new ones in arrival order. A window of 0 is arrival order alone.
- Answer `403`, with the code of ADR-0015, to a student outside the round's list.

Admission:

- Every second, raise the round's mark by the smaller of N and the places left under M, never past the last number given.
- A student whose number the mark reaches is admitted, and must take an admission ticket within the claim window, or joins again at the back. Each admission records its configuration and list versions (CORE-06).
- The ticket is a JWT that expires with the admission, signed by the waiting room's key, published as JWKS ([ADR-0003](0003-use-jwt-rsa.md)). Its `sub` is the student ID, and it names the tenant and the round.
- When an admitted student's last page closes, the SDK reports it. The place is freed after one minute unless the student returns.

The SDK reads the mark, which a cache serves, again after `Retry-After`, 1 s at first, and takes the ticket once admitted.

Submission:

- The gateway checks the ticket in `X-Admission-Ticket`: signature, expiry, and `sub` and tenant against the student ticket. It passes the ticket's round on, which `seat-inventory-service` compares with the submission's. Any failure gets `403` `ADMISSION_REQUIRED`.
- `seat-inventory-service` publishes an event per submission (ADR-0016). If all sections registered, the waiting room ends the admission, consuming each `eventId` once (CORE-19).
- After an admission and the round's wait, a join gives a new number.

The SDK and demo school add the countdown, a locked page, and a new join after `ADMISSION_REQUIRED`.

## Consequences

Better:

- Clicking faster or more often gains nothing, and the opening peak spreads over the draw window.
- Each round admits within its own limits, so one tenant's peak spares the others.

Worse:

- The platform runs one more service, database and signing key.
- Reads may reach 77 times ADR-0011's rate, and raising `Retry-After` misses the 2 s target.
- Nobody enters before the draw, and later joins stand behind everyone in it.
- A crash reports nothing, so its place waits for expiry. A ticket outlives a freed place, so slightly more than M may be inside.
- A student may retry full sections until expiry.
- [Product](../core/product.md) says positions are pushed and names no admission ticket, so it changes after acceptance (DOC-57).
