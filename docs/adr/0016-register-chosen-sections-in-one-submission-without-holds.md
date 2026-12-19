# ADR-0016: Register chosen sections in one submission without holds

## Status

Accepted

## Context

Under [ADR-0007](0007-expire-unconfirmed-seat-holds-with-a-periodic-sweep.md), a student holds a seat in each section, confirms within 5 minutes, and a sweep frees the rest. A hold takes a seat before the student decides, so seats sit in undecided holds at the peak, and a student can hold seats only to keep others out. Assumption: Vietnam National University, Hanoi lets students tick sections on the page, and one submission claims them all or none.

Constraints:

- A section never registers past its capacity (CORE-01), and a retried request reaches one outcome per section (CORE-02).
- Every outcome records the rule and configuration version behind it (CORE-06). The mode, sets and credit cap come from the round's configuration of ADR-0015.
- Sets and credits are imported on the cold path (ADR-0015), so a submission evaluates only what depends on its own sections (CORE-14).
- ADR-0017 ends an admission when a submission registers every section in it.

Predictions:

- Assumption: a student submits 6 sections. All or none then keeps a busy section's row lock while it claims the other five, about 6 times as long as a hold does. Its p99 may reach 6 times the 48 to 93 ms of direct holds in [ADR-0011](0011-use-k6-for-load-tests.md), past 300 ms.
- Assumption: claiming in a fixed order leaves no deadlock.

k6 measures both: 10 virtual users submit 6 sections, 2 of them among 20 busy ones, in each mode, recording p99 and deadlocks.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| When a seat is taken | At submission: no undecided holds, no sweep | A hold at each tick, confirmed later: students hold and release over and over, and a sweep runs |
| Mode | Per round, set by each tenant: one by one, or all or none | One mode for every tenant: schools differ |
| Code for all or none | The submission is one set whose sections go together | A path of its own: two paths to test |
| Lock order | Ascending section ID | Request order: two submissions with crossed orders deadlock |
| Retry | The student and section pair stays unique, as in [ADR-0006](0006-make-seat-holds-idempotent-per-student-and-section.md) | A client key per submission: two clicks may carry two keys |
| Freed seat | Back to the section, for the first submission | A waitlist now: only if the regulations read for ADR-0015 show that a school needs one |

## Decision

Remove holds: `HELD`, `CONFIRMED`, `EXPIRED`, the hold period, the sweep and its index, and their operations. Add operations to submit, drop and list registrations. The contract breaks (API-23), without `/api/v2/` (API-24), since no client outside the repository exists.

Submission:

- A submission sends a round and its section IDs to `seat-inventory-service`, which the gateway lets through with an admission ticket (ADR-0017).
- A section the student is already registered in returns that registration unchanged, so a retry ends as the first attempt did.
- Then, without claiming, check the new sections against the round's student list (ADR-0015), the credit cap, and the sets that allow at most one section. The cap and the sets also count the student's registrations, each section once. A breach of the credit cap rejects every new section, and a set's breach rejects its new sections, or every new section in all or none.
- Insert one registration per new section, then claim seats in ascending section ID with the conditional update of [ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md).
- One by one: each section commits alone, and a full one gets `SECTION_FULL`.
- A set whose sections go together, or the whole submission in all or none, is one transaction. If any section fails, it rolls back, and each other section with a seat left gets `OTHER_SECTION_FAILED`.
- The response gives each section `REGISTERED` or its error code, with the configuration and list versions, which each registration also stores (CORE-06).
- An unreachable database answers `503` `SERVICE_UNAVAILABLE`, and the student may send again.

Drop:

- A drop marks the registration dropped and gives its seat back in one transaction.
- Per round, a tenant chooses whether drops are allowed, and whether a dropped section stays closed to that student, who then gets `SECTION_CLOSED_AFTER_DROP`. Drops default to allowed, as the [University of Engineering and Technology](https://uet.vnu.edu.vn/thoi-khoa-bieu-chinh-thuc-hoc-ky-nam-hoc-2023-2024/) lets students remove sections within a round (read 2026-12-18). Assumption: a dropped section stays open by default.
- A freed seat, or one added to the capacity, goes to the next submission.

Event: publish `SubmissionDecided` through the transactional outbox of EVT-18, keyed by student ID. It carries `eventId`, `occurredAt`, the tenant, the round, the student, the configuration and list versions, and each section's outcome.

Records: this decision supersedes ADR-0007 and [ADR-0008](0008-index-held-holds-by-expiry-for-the-sweep.md). ADR-0005 stands. From ADR-0006, inserting before claiming stands, now for registrations, and the student and section pair stays unique among registrations not dropped, so each drop stays on record.

Core, after acceptance (DOC-57):

- In [product](../core/product.md), the Hold concept becomes Submission and Registration, and scope item 2, the student's role and the hot path say submitting. The configuration loses the hold duration.
- Scope item 3 and the waitlist wait for the regulations read for ADR-0015.
- Scope item 6 shows seats left instead of pushing them (ADR-0017).
- CORE-01 counts registered seats instead of held and confirmed ones, and CORE-03 becomes "A dropped registration MUST give its seat back to the section."

## Consequences

Better:

- No seat waits in an undecided hold, and no sweep scans for expiry.
- A student cannot keep seats from others without registering for them.

Worse:

- A student learns that a section is full only on submitting, then sends an edited list.
- All or none holds busy rows longer.
- The software development kit (SDK) and the demo school change with the contract.
- A freed seat goes to whoever submits first, maybe a script; ADR-0017 bounds how many are inside.
