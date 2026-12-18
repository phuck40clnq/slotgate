# ADR-0017: Admit students in arrival order through a waiting room service

## Status

Proposed

## Context

When a registration round opens, 20,000 students arrive, 90 % in the first 60 s, and [product](../core/product.md) admits them through a waiting room. Under ADR-0016, a submission sends all of a student's chosen sections in one request, each claimed by the conditional update of [ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md). Submissions to a popular section wait in turn for its row lock, so more machines do not speed them up. Without a gate, seats go to whoever retries most or uses a tool, not whoever came first.

Constraints:

- Settings come from a round's versioned configuration, owned by the service ADR-0015 names, not environment variables.
- Tenants stay apart in data and load (CORE-11, CORE-04), and the hot path neither calls a school system nor evaluates a rule the cold path can compute (CORE-14).

Predictions:

- Assumption: students waiting on a countdown join as it ends, so 10,000 joins may come in one second, against 300 per second over the first minute.
- Assumption: a position shown within 2 s of a change, the target in [product](../core/product.md), takes one read per waiting student per second. That is 20,000 reads per second, 77 times the 259 holds per second measured through the gateway in [ADR-0011](0011-use-k6-for-load-tests.md).
- Assumption: a student stays about 3 minutes after admission, so admitting N per second keeps about 180 × N inside (Little's law).

k6 measures them by ramping joins and reads until p99 passes 300 ms, and by counting students inside every second.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| Owner | A new `waiting-room-service`: no service owns arrival order (CORE-16), and its reads stay off the database of submissions | `seat-inventory-service`: one database for reads and submissions; the gateway: it keeps no state |
| Store | PostgreSQL, as every service | Redis: new infrastructure before a measurement shows PostgreSQL short |
| Order | First come, first served, from the opening time | Shuffling those waiting before opening: fairer to slow networks, but a draw to store and explain |
| Limits | M students inside and N admitted per second | N alone: slow submissions pile students up inside; M alone: an empty round admits M in one second |
| Position | The client subtracts the round's shared mark from its number, again after `Retry-After` | Server-sent events: 20,000 connections open through the gateway, each still sent every change |
| Proof of admission | An admission ticket: a JWT that the waiting room signs and the gateway checks | A claim in the student ticket: issued before the student waits; asking the waiting room per submission: a call on the hot path |
| Partial success | The admission goes on, so the student fixes the rest | Ending it: the student queues again for the missing sections |

## Decision

Run `waiting-room-service` on port 8085 with its own PostgreSQL database, every table carrying `tenant_id` under the row-level security of ADR-0015.

Settings:

- Keep a projection of each round's configuration and student list from their owner's events (CORE-10), so a join reads one local row.
- Read per round the opening time, M, N, the admission length, and a wait before joining again. Assumption: 20 minutes and no wait are fair defaults.
- M or N may be unlimited; with both, a join admits at once. Their defaults are the highest that keep submission p99 under 300 ms in k6.

Joining:

- Before the opening time, answer with that time and no number, so the page counts down.
- From then, give a student the round's next number, the same one on a repeated join or reload.
- Answer `403`, with the code of ADR-0015, to a student outside the round's list.

Admission:

- Every second, raise the round's mark by the smaller of N and the places left under M, never past the last number given.
- A student whose number the mark reaches is admitted, and takes an admission ticket that expires with the admission. Each admission records its configuration and list versions (CORE-06).
- The ticket is a JWT signed by the waiting room's own key, published as JWKS ([ADR-0003](0003-use-jwt-rsa.md)). Its `sub` is the student ID, and it names the tenant and the round.

The software development kit (SDK) shows the student's number minus the mark, one value per round that a cache serves. It reads again after `Retry-After`, 1 s at first.

Submission:

- The gateway checks the ticket in `X-Admission-Ticket`: signature, expiry, and `sub` and tenant against the student ticket. Otherwise it answers `403` `ADMISSION_REQUIRED`.
- `seat-inventory-service` publishes an event per submission (ADR-0016), saying whether every section was registered. If so, the waiting room ends the admission, consuming each `eventId` once (CORE-19).
- A failed or partial submission keeps the admission, and expiry ends it, so a late event changes nothing.
- After an admission ends, a join gives a new number after the round's wait.

The SDK and the demo school add the countdown, the position, a locked page outside the round, and a new join after `ADMISSION_REQUIRED`.

## Consequences

Better:

- Seats go in order of arrival, not to whoever retries most.
- Each round admits within its own limits, so one tenant's peak takes nothing from another.

Worse:

- The platform runs one more service, database and signing key.
- At 1 s, reads may reach 77 times the rate measured in [ADR-0011](0011-use-k6-for-load-tests.md), and raising `Retry-After` misses the 2 s target.
- Joins in the opening second favour fast networks.
- An admitted student who leaves keeps a place inside until the admission expires.
- Deciding sections one by one lets a student retry full sections until the admission expires.
- [Product](../core/product.md) says positions are pushed and names no admission ticket, so it changes after acceptance (DOC-57).

To watch: joins and mark reads per second, and students inside against M.
