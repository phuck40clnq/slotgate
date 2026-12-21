# infrastructure/load-tests

The k6 scripts that measure the services under load and check that they stay correct. For anyone who measures a latency or tests a prediction about the services.

## Why it exists

A prediction about performance is only checked by a run. Each script is one scenario, run against the services as they run on a machine, so a result can be repeated and compared. Why k6: [ADR-0011](../../docs/adr/0011-use-k6-for-load-tests.md).

## Configuration

- `gateway-hold-latency.js` measures how long a hold takes. Each request holds a seat for a new (student, section) pair, in sections with a seat for every student.
- `gateway-seat-contention.js` checks that a section is not oversold (CORE-01). Every student asks for a seat in the same section at the same moment, and the section has fewer seats than there are students.

The scripts read these variables, passed as `-e NAME=value`:

| Variable | Read by | Meaning |
|---|---|---|
| `RUN_ID` | Both | Names the run, in at most 17 characters; the codes of the sections it opens start with `load-<RUN_ID>-`, so each run needs a new one |
| `STUDENTS_FILE` | Both | A JSON array of `{"student": "<UUID>", "token": "<token>"}`, where each token is one the gateway accepts and whose `sub` is that student. Give an absolute path, because k6 reads a relative one from the folder of the script |
| `SEAT_INVENTORY_URL`, `GATEWAY_URL` | Both | Default to `http://localhost:8084` and `http://localhost:8080` |
| `GATEWAY_SECRET` | Both | The secret of `seat-inventory-service`, sent when a script calls it directly; defaults to the one of the `local` profile |
| `ROUTE` | `gateway-hold-latency.js` | `direct` sends holds to `seat-inventory-service`, `gateway` sends them through the gateway |
| `VUS` | `gateway-hold-latency.js` | Concurrent virtual users; defaults to `10` |
| `WARMUP_HOLDS`, `MEASURED_HOLDS` | `gateway-hold-latency.js` | Holds sent before measuring and measured holds; default to `200` and `2000` |
| `SEATS` | `gateway-seat-contention.js` | The seats of the contended section, fewer than the students in `STUDENTS_FILE`; defaults to `10` |
| `WARMUP_SECONDS` | `gateway-seat-contention.js` | The time for every student to hold a warm-up seat before the contention starts; defaults to `15` |

## Run

Install k6, start `seat-inventory-service`, `auth-service` and the gateway with the `local` profile as their READMEs show, then run each route from the repository root:

```bash
k6 run -e ROUTE=direct -e RUN_ID=r1-direct -e STUDENTS_FILE="$PWD/students.json" infrastructure/load-tests/gateway-hold-latency.js
k6 run -e ROUTE=gateway -e RUN_ID=r1-gateway -e STUDENTS_FILE="$PWD/students.json" infrastructure/load-tests/gateway-hold-latency.js
```

The summary line `{ phase:measure }` under `http_req_duration` gives the measured holds; `checks{phase:measure}` fails when a hold did not answer `201`.

Run the contention with the same services, then compare its result with the database:

```bash
k6 run -e RUN_ID=c1 -e SEATS=10 -e STUDENTS_FILE="$PWD/students.json" infrastructure/load-tests/gateway-seat-contention.js
psql -d slotgate_seat_inventory -c "SELECT s.capacity, s.reserved_seats, count(h.id) AS holds, count(DISTINCT h.student_id) AS students FROM section s LEFT JOIN seat_hold h ON h.section_id = s.id WHERE s.code = 'load-c1-contended' GROUP BY s.id"
```

k6 exits with a code other than `0` unless `seats_held` equals `SEATS`, `refused_as_full` equals the number of the other students, and every check passes. A failed warm-up hold fails a check too, so read the two counters before concluding that the section was oversold. In the database, `holds` and `students` must both equal `capacity`. `reserved_seats` equals it too, until the holds expire after `SEAT_HOLD_TTL`.

## Details

- Each run leaves its sections and holds in the local database of `seat-inventory-service`.
- Stop builds on the machine while measuring, and record the conditions with the result, as ADR-0011 does.
