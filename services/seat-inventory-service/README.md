# seat-inventory-service

Owns sections and their seats, and guarantees that a section is never oversold. For anyone who changes holds, confirmation or expiry, or calls them.

## Why it exists

Holding and confirming seats is the strongly consistent core of the hot path in the [product requirements](../../docs/prd-2026-10-17.pdf), and CORE-01 must hold under any concurrency, so one service owns every seat.

## API and events

The contract is [seat-inventory.openapi.yaml](../../contracts/openapi/seat-inventory/seat-inventory.openapi.yaml), with every status and error code. Through the gateway, the prefix is `/api/seat-inventory` instead of `/api/v1/seat-inventory`.

| Method and path | Purpose |
|---|---|
| `POST /api/v1/seat-inventory/sections` | Open a section with a unique code, a title and a capacity |
| `GET /api/v1/seat-inventory/sections` | List every section with the seats left |
| `GET /api/v1/seat-inventory/sections/{sectionId}` | Read a section and the seats left |
| `GET /api/v1/seat-inventory/seat-counts` | Stream the seats left of every section as they change |
| `POST /api/v1/seat-inventory/sections/{sectionId}/holds` | Hold one seat for the student in `X-Internal-User-Id` |
| `POST /api/v1/seat-inventory/sections/{sectionId}/holds/{holdId}/confirmation` | Confirm the student's hold before it expires |
| `GET /api/v1/seat-inventory/me/holds` | List the current holds of the student in `X-Internal-User-Id` |

Every request except `GET /actuator/health` needs the `X-Internal-Gateway-Secret` that the gateway adds, and gets `403` without it ([ADR-0021](../../docs/adr/0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)). The service publishes no event.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8084` | The HTTP port |
| `SERVICE_NAME` | `seat-inventory-service` | The application name |
| `SPRING_PROFILES_ACTIVE` | None | `local` connects to the PostgreSQL server on the host |
| `GATEWAY_SECRET` | Only in `local`, and public | Proves that a request came through the gateway; at least 32 characters |
| `DB_URL` | None | The JDBC URL of the database outside `local` |
| `DB_NAME` | `slotgate_seat_inventory` | The database of the `local` profile, on `localhost:5432` |
| `DB_USER`, `DB_PASS` | `slotgate_seat_inventory` in `local` | The role and password of the database |
| `DB_POOL_SIZE` | `10` | Connection pool size |
| `SEAT_HOLD_TTL` | `PT5M` | How long a student has to confirm a hold |
| `SEAT_HOLD_SWEEP_INTERVAL` | `PT5S` | The pause between two sweeps that give the seats of expired holds back |
| `SEAT_HOLD_SWEEP_ENABLED` | `true` | `false` stops this instance from sweeping |
| `SEAT_STREAM_LIMIT` | `1000` | The seat count streams this instance serves at once; `0` refuses all |
| `SEAT_STREAM_READ_INTERVAL` | `PT1S` | The pause between two reads for the open streams |
| `SEAT_STREAM_KEEP_ALIVE_INTERVAL` | `PT10S` | The longest silence of a stream, at most `PT15S` |
| `SEAT_STREAM_MAX_DURATION` | `PT5M` | How long one stream lasts, at most `PT5M` |

## Run

Follow [Getting started](../../README.md#getting-started) for the shared build files and the database, then:

```bash
cd services/seat-inventory-service
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

The script below needs `curl` and `jq`. It opens the [simulated sections](scripts/simulated-sections.json) in the running service, and skips a section whose code exists:

```bash
services/seat-inventory-service/scripts/seed-simulated-sections.sh
```

For another instance, set `SEAT_INVENTORY_URL` and its `GATEWAY_SECRET`.

## Test

```bash
cd services/seat-inventory-service
./mvnw verify
```

This needs no Docker: the tests start their own PostgreSQL ([ADR-0004](../../docs/adr/0004-run-integration-tests-on-embedded-postgresql.md)).

Each scenario runs on demand, by its name, and prints its numbers:

```bash
cd services/seat-inventory-service
./mvnw verify -Dit.test=OversellScenario
```

| Scenario | What it reproduces | Duration |
|---|---|---|
| `OversellScenario` | Overselling under concurrent holds | About 30 s |
| `DoubleClickScenario` | A double click or a retry of the same hold | About 30 s |
| `PhantomHoldScenario` | Holds that are never confirmed, with and without the sweep | About 35 s |
| `ConfirmExpiryRaceScenario` | A confirmation racing the expiry of the same hold | About 35 s |
| `SweepLoadScenario` | The sweep under load, without and with the index on expiry | About 2 min |

One run each, build included, on the development laptop on 2026-11-27.

## Details

### How overselling is prevented

A claim is one conditional `UPDATE`, in `SeatInventoryPersistenceAdapter`. See [ADR-0005](../../docs/adr/0005-claim-seats-with-an-atomic-conditional-update.md).

### How repeated requests are handled

The hold is saved before the seat is claimed. In `SeatHoldPersistenceAdapter`, a unique `(section_id, student_id)` over active holds turns a double click or a retry into the existing hold. See [ADR-0006](../../docs/adr/0006-make-seat-holds-idempotent-per-student-and-section.md).

### How holds end

A hold lasts `SEAT_HOLD_TTL`. The student confirms it before then, or a sweep every `SEAT_HOLD_SWEEP_INTERVAL` expires it and gives the seat back, one section per transaction. See [ADR-0007](../../docs/adr/0007-expire-unconfirmed-seat-holds-with-a-periodic-sweep.md).

Under load a sweep takes seconds, so a seat comes back several intervals after its hold expired. See [ADR-0008](../../docs/adr/0008-index-held-holds-by-expiry-for-the-sweep.md).

### How pages see seats fill up

While a stream is open, one query per `SEAT_STREAM_READ_INTERVAL` reads the seats left for all streams. Each stream then sends what changed, on a thread of its own, so a slow page delays nobody. A stream keeps its place under `SEAT_STREAM_LIMIT` until a write to a page that left fails. See [ADR-0019](../../docs/adr/0019-push-seats-left-to-pages-with-server-sent-events.md).
