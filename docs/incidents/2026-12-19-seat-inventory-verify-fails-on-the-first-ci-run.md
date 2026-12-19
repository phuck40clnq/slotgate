# Seat inventory verify fails on the first CI run

| Field | Value |
|---|---|
| Detected | 2026-12-19 07:04 UTC |
| Status | resolved |
| Severity | minor |
| Services | `seat-inventory-service` |
| Commit | `c7e2191`, the merge of `a3db7c2` into `2c40905` that GitHub tests |
| Related | #94, #91, ADR-0006 |

## Summary

The first run of the `verify` workflow, on #94, failed 2 of the 59 integration tests of `seat-inventory-service`. On Linux the clock of the service reads nanoseconds, while the database keeps microseconds. The first answer to a reservation therefore gave other times than every later answer about the same hold, by less than a microsecond. On macOS the clock reads microseconds, so the same tests always passed there.

## Timeline

All times on 2026-12-19.

| Time (UTC) | Event |
|---|---|
| 07:03:53 | The job `java (services/seat-inventory-service)` starts on `ubuntu-26.04` |
| 07:04:22 | The 57 unit tests pass |
| 07:04:32 | `StudentHoldApiIT` fails 1 of 3 tests |
| 07:04:33 | `SectionApiIT` fails 1 of 18 tests |
| 07:04:36 | Maven reports `BUILD FAILURE`: 2 of 59 integration tests failed |

## Symptoms

The job runs `./mvnw --batch-mode --no-transfer-progress verify` with Temurin 21. It is the first time that the tests of this service ran on Linux. On the development machine, macOS with Java 21.0.8, the last full run passed 57 unit tests and 59 integration tests.

## Evidence

The log of the failed run, without the job name and the timestamp that GitHub puts before each line:

```text
[ERROR]   SectionApiIT.returnsTheSameHoldWhenTheStudentAsksAgainForTheLastSeat:99
expected: SeatHoldResponse[holdId=b1ab29b0-904a-4e8b-9073-6e0081162e54, sectionId=12cd9b73-bb52-4734-bb1e-04a3e51aa730, studentId=00000000-0000-0000-0000-00000000000b, heldAt=2026-12-19T07:04:33.013696411Z, expiresAt=2026-12-19T07:09:33.013696411Z, status=HELD]
 but was: SeatHoldResponse[holdId=b1ab29b0-904a-4e8b-9073-6e0081162e54, sectionId=12cd9b73-bb52-4734-bb1e-04a3e51aa730, studentId=00000000-0000-0000-0000-00000000000b, heldAt=2026-12-19T07:04:33.013696Z, expiresAt=2026-12-19T07:09:33.013696Z, status=HELD]
[ERROR]   StudentHoldApiIT.listsTheHeldAndConfirmedSeatsOfTheCallingStudentByCode:56
[ERROR] Tests run: 59, Failures: 2, Errors: 0, Skipped: 0
```

`StudentHoldApiIT` shows the same difference: it expected `heldAt=2026-12-19T07:04:32.752413547Z` and got `heldAt=2026-12-19T07:04:32.752414Z`.

The clock of the development machine never reads finer than a microsecond, measured with `Clock.systemUTC()` and `getNano() % 1_000 != 0`:

```text
java 21.0.8 on Mac OS X: readings finer than a microsecond: 0 of 200000
```

The PostgreSQL driver 42.7.4, the one packaged in the service, rounds an `OffsetDateTime` to microseconds, measured with its `TimestampUtils.toString`:

```text
2026-12-19T08:00:00.123456789Z
PostgreSQL driver writes it as: 2026-12-19 08:00:00.123457+00
```

## Investigation

| # | Hypothesis | How it was tested | Result |
|---|---|---|---|
| 1 | A clock finer than a microsecond gives one hold two times: the first answer comes from memory, and a later one from a `TIMESTAMPTZ` column | Before the log was read, every test ran on macOS on a copy whose clock adds 789 ns; then the log was compared | Confirmed: the copy failed the same 2 of 59 tests as the log, and no other |
| 2 | `DatabaseUnavailableIT` fails again, as in the [incident of 2026-12-18](./2026-12-18-seat-hold-answers-500-instead-of-503-while-the-database-is-down.md) | The log | Rejected: the run includes #91, and that test passed |

## Root cause

The service used times finer than its database can keep. `ClockConfig` gave every use case `Clock.systemUTC()`, which reads nanoseconds on Linux, and `held_at` and `expires_at` are `TIMESTAMPTZ` columns, which keep microseconds. `ReserveSeatService` answers a new hold from memory and a repeated request from the database, so the two answers differed. ADR-0006 promises the same hold to a repeated request.

The trigger is the operating system: any Linux host shows the difference, also in production, and macOS hides it.

## Resolution

The pull request that moves this record to `resolved` holds the fix. `ClockConfig` truncates the clock of the service to microseconds, so `held_at` and `expires_at` are computed, answered and stored with the same digits.

`ClockConfigIT` gives the service a source of time that ends in 789 ns and reserves the same seat twice. It replaces the source only, so the time still passes through the truncation, and it fails on macOS without the fix:

```text
expected: 2026-12-19T08:00:00.123456789Z
 but was: 2026-12-19T08:00:00.123457Z
```

| Run of `./mvnw verify` on macOS | Before the fix | After the fix |
|---|---|---|
| With the clock of the machine | 59 integration tests pass | 60 pass |
| On a copy whose clock adds 789 ns | 2 of 59 fail | 60 pass |

The fix has not run on Linux yet. The first run of the workflow that includes it is the check.

## Lessons

- A test that compares a time from memory with one from the database depends on the clock of the machine. The two failing tests were right, and macOS hid the defect from every earlier run.
- The first CI run on Linux found within 45 s what no run on the development machine could.
- A service that stores the time of an injected clock needs the same truncation.
