# Seat hold answers 500 instead of 503 while the database is down

| Field | Value |
|---|---|
| Detected | 2026-12-18 10:10 UTC |
| Status | resolved |
| Severity | minor |
| Services | `seat-inventory-service` |
| Commit | `18376b1` |
| Related | #68, API-19 |

## Summary

A check of `main` failed one case of `DatabaseUnavailableIT`: with its database stopped, `POST /api/v1/seat-inventory/sections/{sectionId}/holds` answered `500` instead of `503`. When the database stops under a transaction, the rollback fails on the same dead connection, and the handler answers the resulting `TransactionSystemException` with `500`. The test reaches that path only when the pool hands out a connection without checking it, as it does for one used or opened in the last 500 ms. The handler now answers `503` when the causes of such a failure show a lost connection.

## Timeline

All times on 2026-12-18.

| Time (UTC) | Event |
|---|---|
| 10:10:53 | `DatabaseUnavailableIT` starts a PostgreSQL server of its own, and Flyway applies 6 migrations to it |
| 10:10:54.336 | The test stops that server, in 108 ms |
| 10:10:54.646 | For `GET .../sections`, the pool checks 9 connections, finds each closed and drops it |
| 10:10:54.652 | The pool hands out a tenth connection without checking it; the query fails with SQLSTATE `57P01`, and the service answers `503` |
| 10:10:54.686 | For `POST .../holds`, the pool hands out a connection without checking it; the `INSERT` fails with `57P01` |
| 10:10:54.689 | The rollback fails as well, and its exception replaces the first one |
| 10:10:54.691 | The handler logs `Unexpected failure`, and the service answers `500` |
| 10:10:58 | Maven reports `BUILD FAILURE`: 1 of 59 integration tests failed |
| 10:12 to 10:13 | Three runs of `DatabaseUnavailableIT` alone pass |

## Symptoms

Before the weekly report, `./mvnw verify` ran in `seat-inventory-service` on `main` at `18376b1`, the first full run since the merges of #64 to #74. The 46 unit tests passed, and 1 of the 59 integration tests failed. No commit has changed `seat-inventory-service` since #68 added `DatabaseUnavailableIT`, and the run for the review of #68 passed all 59.

## Evidence

The full run, its output saved to a file:

```bash
services/seat-inventory-service/mvnw -f services/seat-inventory-service/pom.xml verify > seat-verify.log 2>&1
```

```text
[ERROR] com.example.seatinventory.common.error.DatabaseUnavailableIT.answersAsUnavailableWhileTheDatabaseIsDown(HttpMethod, String)[2] -- Time elapsed: 0.036 s <<< FAILURE!
org.opentest4j.AssertionFailedError: 

expected: 503 SERVICE_UNAVAILABLE
 but was: 500 INTERNAL_SERVER_ERROR
	at com.example.seatinventory.common.error.DatabaseUnavailableIT.answersAsUnavailableWhileTheDatabaseIsDown(DatabaseUnavailableIT.java:61)
[ERROR] Tests run: 59, Failures: 1, Errors: 0, Skipped: 0
```

The service log of the failing `POST`, found by its trace ID, without the stack traces:

```bash
grep '5e464601-f514-4916-9ec7-b672292e2cfd' seat-verify.log | sed 's/,"errorStack":.*}$/}/'
```

```text
{"timestamp":"2026-12-18T10:10:54.686603Z","level":"WARN","service":"seat-inventory-service","env":"default","logger":"com.zaxxer.hikari.pool.ProxyConnection","thread":"http-nio-auto-2-exec-2","message":"HikariPool-2 - Connection org.postgresql.jdbc.PgConnection@1b641352 marked as broken because of SQLSTATE(57P01), ErrorCode(0)","mdc":{"traceId":"5e464601-f514-4916-9ec7-b672292e2cfd","correlationId":"5e464601-f514-4916-9ec7-b672292e2cfd"}}
{"timestamp":"2026-12-18T10:10:54.689286Z","level":"ERROR","service":"seat-inventory-service","env":"default","logger":"org.springframework.transaction.interceptor.TransactionInterceptor","thread":"http-nio-auto-2-exec-2","message":"Application exception overridden by rollback exception","mdc":{"traceId":"5e464601-f514-4916-9ec7-b672292e2cfd","correlationId":"5e464601-f514-4916-9ec7-b672292e2cfd"}}
{"timestamp":"2026-12-18T10:10:54.69136Z","level":"ERROR","service":"seat-inventory-service","env":"default","logger":"com.example.seatinventory.common.error.GlobalExceptionHandler","thread":"http-nio-auto-2-exec-2","message":"Unexpected failure","mdc":{"traceId":"5e464601-f514-4916-9ec7-b672292e2cfd","correlationId":"5e464601-f514-4916-9ec7-b672292e2cfd"}}
```

The first line of each of their stack traces, and its `Caused by` lines:

```bash
grep '5e464601-f514-4916-9ec7-b672292e2cfd' seat-verify.log | grep -o '"errorStack":"[^\\]*\|Caused by: [^\\]*'
```

```text
"errorStack":"org.postgresql.util.PSQLException: FATAL: terminating connection due to administrator command
"errorStack":"org.springframework.dao.DataAccessResourceFailureException: PreparedStatementCallback; SQL [INSERT INTO seat_hold (id, section_id, student_id, held_at, expires_at, status)
Caused by: org.postgresql.util.PSQLException: FATAL: terminating connection due to administrator command
"errorStack":"org.springframework.transaction.TransactionSystemException: JDBC rollback failed
Caused by: java.sql.SQLException: Connection is closed
```

The handler answers `503` for two exception types only, in `GlobalExceptionHandler.java` at `18376b1`:

```java
    @ExceptionHandler({
        DataAccessResourceFailureException.class,
        CannotCreateTransactionException.class
    })
```

The test alone, three times, each output saved to its own file, `rerun-1.log` to `rerun-3.log`:

```bash
services/seat-inventory-service/mvnw -q -f services/seat-inventory-service/pom.xml verify -Dit.test=DatabaseUnavailableIT > rerun-1.log 2>&1
```

Each run passed both cases, answering `503` from `CannotGetJdbcConnectionException` for `GET` and from `CannotCreateTransactionException` for `POST`. Before that, each logged one line like the one below for every connection of the pool:

```text
"message":"HikariPool-1 - Failed to validate connection org.postgresql.jdbc.PgConnection@326312ac (This connection has been closed.). Possibly consider using a shorter maxLifetime value."
```

`grep -c 'Failed to validate connection'` counts 32 such lines in each rerun file and 9 in `seat-verify.log`, all on the thread of the failing run's `GET`.

The service uses HikariCP 5.1.0:

```bash
services/seat-inventory-service/mvnw -f services/seat-inventory-service/pom.xml dependency:list -DincludeArtifactIds=HikariCP
```

```text
[INFO]    com.zaxxer:HikariCP:jar:5.1.0:compile -- module com.zaxxer.hikari
```

Its `HikariPool`, read with `javap -c -p -constants -cp ~/.m2/repository/com/zaxxer/HikariCP/5.1.0/HikariCP-5.1.0.jar com.zaxxer.hikari.pool.HikariPool`, sets `aliveBypassWindowMs` from the system property `com.zaxxer.hikari.aliveBypassWindowMs`, 500 ms by default. In `getConnection`, it calls `isConnectionDead` only when more than that time has passed since the connection's `lastAccessed`.

## Investigation

| # | Hypothesis | How it was tested | Result |
|---|---|---|---|
| 1 | A merge after #68 changed the service | `git log c77ae0b~1..origin/main -- services/seat-inventory-service` | Rejected: #68 is the only commit |
| 2 | The case fails on every run | `DatabaseUnavailableIT` alone, three times | Rejected: 3 of 3 passed, so the failure depends on timing |
| 3 | The `500` comes from a failed rollback that replaces the database error, and the handler maps that type to `500` | The service log of the failing request, and the handler's `@ExceptionHandler` lists | Confirmed: `TransactionSystemException: JDBC rollback failed` reaches `handleUnexpected` |
| 4 | The pool hands out a connection without checking it when the connection was used or opened in the last 500 ms | `javap` on HikariCP 5.1.0; the count of `Failed to validate connection` lines in each run | Confirmed: the passing runs check all 32 connections, the failing run 9 before one goes out unchecked |

## Root cause

The service answers `503` for a database outage only when the outage surfaces as `DataAccessResourceFailureException` or `CannotCreateTransactionException`. When the database stops under a request inside a transaction, the statement fails, and the rollback then fails on the same dead connection. Spring throws `TransactionSystemException` in place of the first error, and the handler maps that type to `500`. Assumption: the other `@Transactional` use cases behind an HTTP endpoint, confirming a hold and opening a section, answer the same way; only reserving a seat was observed.

The trigger is timing: the test meets this path only when the pool hands out a connection it did not check, one used or opened less than 500 ms before.

## Resolution

The pull request that moves this record to `resolved` holds the fix. `GlobalExceptionHandler` answers a `TransactionSystemException` with `503` when an `SQLException` among its causes has an SQLState of class `08` or from `57P01` to `57P03`. It also searches the causes of the statement error that a failed rollback replaced, because the closed connection's exception from HikariCP carries no SQLState. Any other `TransactionSystemException` still answers `500`, and the details stay in the log, as API-20 requires.

`GlobalExceptionHandlerTest` throws each case from a controller behind Spring MVC, so every run takes the path that the pool reached only sometimes:

```bash
services/seat-inventory-service/mvnw -f services/seat-inventory-service/pom.xml test -Dtest=GlobalExceptionHandlerTest
```

| Run | Before the fix | After the fix |
|---|---|---|
| `GlobalExceptionHandlerTest`, 11 cases | 7 fail with `expected: 503 but was: 500` | 11 pass |
| `./mvnw verify` in `seat-inventory-service` | 46 unit tests pass, 1 of 59 integration tests fails | 57 unit tests and 59 integration tests pass |

## Lessons

- One stopped database reached the handler as 4 exception types, depending on where the request met it: `DataAccessResourceFailureException`, `CannotGetJdbcConnectionException`, `CannotCreateTransactionException` and `TransactionSystemException`.
- A test that stops a real dependency takes whichever path the timing gives, and found this one in 1 of 4 runs. A handler test per failure covers each path on every run.
- 12 days passed between #68 and the next full build of `main`. Without CI, a test that fails only sometimes shows only when someone runs every test.
- Whether `auth-service` also answers a failed commit with `500` is not checked; its handler has no case for `TransactionSystemException`.
