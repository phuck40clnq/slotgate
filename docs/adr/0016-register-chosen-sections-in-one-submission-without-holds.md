# ADR-0016: Register chosen sections in one submission without holds

## Status

Accepted

## Context

Under [ADR-0007](0007-expire-unconfirmed-seat-holds-with-a-periodic-sweep.md), a student holds a seat in each section, confirms within 5 minutes, and a sweep frees the rest. Seats then sit in undecided holds, and a student can hold seats only to keep others out. Assumption: Vietnam National University, Hanoi lets students tick sections on the page, and one submission claims them all or none.

Constraints:

- A section never registers past its capacity (CORE-01), and a retried request reaches one outcome per section (CORE-02).
- The round's configuration of ADR-0015 holds the mode, sets and credit cap, prepared on the cold path, so a submission evaluates only its own sections (CORE-14).
- ADR-0017 ends an admission when a submission registers every section in it.

Predictions:

- Assumption: a student submits 6 sections. All or none then locks a busy row about 6 times as long as a hold, so its p99 may reach 6 times the 48 to 93 ms of [ADR-0011](0011-use-k6-for-load-tests.md), past 300 ms.
- Assumption: claiming in a fixed order leaves no deadlock.

k6 measures both in each mode: 10 virtual users submit 6 sections, 2 among 20 busy ones.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| When a seat is taken | At submission: no undecided holds, no sweep | A hold at each tick, confirmed later: students hold and release repeatedly |
| Mode | Per round and tenant: one by one, or all or none | One mode for all: schools differ |
| One section of a set that goes together | The server adds the others; a tenant may make no such set | Reject it: the student must find them |
| Dropping one of them | The student swaps it or drops the set | The server drops the rest unasked |
| Lock order | Ascending section ID | Request order: crossed submissions deadlock |
| Retry | The student and section pair stays unique, as in [ADR-0006](0006-make-seat-holds-idempotent-per-student-and-section.md) | A client key per submission: two clicks may carry two keys |
| Freed or added seat | To the next submission | A waitlist: ADR-0015 found no need |

## Decision

Remove holds, with their statuses, period, sweep, index and operations. Add operations to submit, drop and list registrations. The contract breaks (API-23) without `/api/v2/` (API-24): no outside client exists.

Submission:

- A submission carries a round, section IDs and, to swap sections, the IDs of registrations to drop. It passes the gateway with an admission ticket (ADR-0017).
- A section the student is already registered in returns that registration unchanged, so a retry ends as the first attempt did. If exactly one set that goes together holds it, the student's others there return too.
- A new section in one set that goes together adds the set's other sections. An added section adds nothing.
- A new section in several, such as a lecture with several labs, needs one set complete, counting sections sent, added and kept, or gets `SET_CHOICE_REQUIRED`.
- Then check the new sections against the round's student list (ADR-0015), the credit cap, and the sets that allow at most one section. The cap and the sets also count kept registrations, each section once. A breach of the cap rejects every new section, and a set's breach rejects its new sections, or every one in all or none.
- Insert one registration per new section, then, in ascending section ID, give back dropped seats and claim new ones with the conditional update of [ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md).
- One by one, each section commits alone, and a full one gets `SECTION_FULL`.
- Sets that go together and share a new section, or the whole submission in all or none, are one transaction. If any section fails, it rolls back, and each other section with a seat left gets `OTHER_SECTION_FAILED`.
- A submission that drops is all or none: if the new lab is full, the student keeps the old one.
- If a registration to drop was dropped before, a retry gets the first answer, any other request `REGISTRATION_ALREADY_DROPPED`.
- Each transaction of a submission or drop first locks the student and term, then reads their registrations again before deciding.
- The response gives each section `REGISTERED` or its error code, with the configuration and list versions, which each registration also stores (CORE-06).

Drop:

- Without a ticket, a student drops one registration, or its whole set in one transaction.
- A drop or swap that takes a kept section's last complete set gets `SET_CHOICE_REQUIRED`.
- Per round, a tenant chooses whether students may drop or swap, and whether each dropped section stays closed to them (`SECTION_CLOSED_AFTER_DROP`). Drops default to allowed, as at the [University of Engineering and Technology](https://uet.vnu.edu.vn/thoi-khoa-bieu-chinh-thuc-hoc-ky-nam-hoc-2023-2024/) (read 2026-12-18). Assumption: by default it stays open.

Event: publish `SubmissionDecided` through the transactional outbox of EVT-18, keyed by student ID. It carries the tenant, round, student, configuration and list versions, and each section's outcome. Each registration dropped publishes `RegistrationDropped` the same way, after it in a swap.

Records: this supersedes ADR-0007 and [ADR-0008](0008-index-held-holds-by-expiry-for-the-sweep.md). The pair of ADR-0006 stays unique among registrations not dropped.

Core, after acceptance (DOC-57):

- In [product](../core/product.md), Submission and Registration replace the Hold, also in scope item 2, the student's role, the hot path and the configuration.
- Scope item 6 shows seats left instead of pushing them (ADR-0017).
- CORE-01 counts registered seats instead of held and confirmed ones, and CORE-03 becomes "A dropped registration MUST give its seat back to the section."

## Consequences

Better:

- No seat waits in an undecided hold or is kept from others without registering.

Worse:

- A student learns that a section is full only on submitting.
- All or none holds busy rows longer, and every transaction locks once more.
- Swapping a lab means queueing for admission again.
- A freed seat goes to whoever submits first, maybe a script.
