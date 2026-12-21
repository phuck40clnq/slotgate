# Gateway resets connections when 200 students connect at once

| Field | Value |
|---|---|
| Detected | 2026-12-21 05:35 UTC |
| Status | investigating |
| Severity | minor |
| Services | `gateway-service` |
| Commit | `b4dd3fb` |
| Related | #106, ADR-0011 |

## Summary

In a load test of 200 students, 3 of the 200 connections to the gateway were reset before a request was sent. The students had not competed for a seat yet, and the section they competed for later was filled exactly. The cause is not known. The first hypothesis is that the queue of new connections on port 8080, which holds 128 on this laptop, was full.

## Timeline

The failure happened on 2026-12-20 in UTC, which was already 2026-12-21 in Vietnam. The script that ran the commands reported only that each one ran to its end, and wrote the exit codes and the output to a file. Nobody opened that file until the author had written a prediction for its numbers, so the failure was noticed more than eight hours later.

| Time (UTC) | Event |
|---|---|
| 2026-12-20 20:41:03 | The gateway starts for a series of measured runs |
| 20:41 to 20:51 | 21 contention runs with 50 to 400 students, and other load, pass without a failed request |
| 20:55:51.663 | A new gateway process, on the same jar, listens on port 8080 |
| 20:55:52 to 20:56:06 | Two latency runs with 10 virtual users pass, the second one through the gateway |
| 20:56:06 | 200 virtual users open their connections at once; 3 are reset |
| 20:56:06.947 to 20:56:07.483 | The other 197 warm-up holds are stored |
| 20:56:22 | The contention itself passes: 10 seats held, 190 students refused as full |
| 2026-12-21 05:35 | The file is read: the exit code is 99. The investigation starts |

## Symptoms

The commands of `infrastructure/load-tests/README.md` were run once, word for word, on services started seconds before. The contention command ended with exit code 99, because its threshold wants every check to pass. That command and its script come with #106.

## Evidence

The command and what k6 reported:

```bash
k6 run -e RUN_ID=c1 -e SEATS=10 -e STUDENTS_FILE="$PWD/students.json" infrastructure/load-tests/gateway-seat-contention.js
```

```text
time="2026-12-21T03:56:06+07:00" level=warning msg="Request Failed" error="Post \"http://localhost:8080/api/seat-inventory/sections/350afd55-f423-4f23-8932-cdc377e90b37/holds\": dial tcp 127.0.0.1:8080: connect: connection reset by peer"
time="2026-12-21T03:56:06+07:00" level=warning msg="Request Failed" error="Post \"http://localhost:8080/api/seat-inventory/sections/350afd55-f423-4f23-8932-cdc377e90b37/holds\": dial tcp 127.0.0.1:8080: connect: connection reset by peer"
time="2026-12-21T03:56:06+07:00" level=warning msg="Request Failed" error="Post \"http://localhost:8080/api/seat-inventory/sections/350afd55-f423-4f23-8932-cdc377e90b37/holds\": dial tcp 127.0.0.1:8080: connect: connection reset by peer"

    ✗ the warm-up seat is held (201)
      ↳  98% — ✓ 197 / ✗ 3
    ✓ a seat is held (201) or the section is full (409)
    ✓ the section has no seats left

    refused_as_full................: 190    12.165834/s
    seats_held.....................: 10     0.640307/s
```

The database of `seat-inventory-service` has the same 197 holds, so the three requests never reached it:

```bash
psql -d slotgate_seat_inventory -c "SELECT s.code, s.capacity, s.reserved_seats, count(h.id) AS holds, min(h.held_at) AT TIME ZONE 'UTC' AS first_hold, max(h.held_at) AT TIME ZONE 'UTC' AS last_hold FROM section s LEFT JOIN seat_hold h ON h.section_id = s.id WHERE s.code LIKE 'load-c1-%' GROUP BY s.id ORDER BY s.code"
```

```text
       code        | capacity | reserved_seats | holds |         first_hold         |         last_hold          
-------------------+----------+----------------+-------+----------------------------+----------------------------
 load-c1-contended |       10 |             10 |    10 | 2026-12-20 20:56:22.083617 | 2026-12-20 20:56:22.108734
 load-c1-warmup    |      200 |            197 |   197 | 2026-12-20 20:56:06.947332 | 2026-12-20 20:56:07.483964
```

The gateway logged nothing between its start and its shutdown:

```text
{"@timestamp":"2026-12-21T03:55:51.789503+07:00","level":"INFO","logger_name":"com.example.gateway.GatewayServiceApplication","message":"Started GatewayServiceApplication in 7.267 seconds (process running for 8.765)"}
{"@timestamp":"2026-12-21T03:56:22.968634+07:00","level":"INFO","logger_name":"org.springframework.boot.web.embedded.netty.GracefulShutdown","message":"Commencing graceful shutdown. Waiting for active requests to complete"}
```

The limit of macOS for a queue of new connections, and the queue of a later process of the same gateway jar. The third number is the longest that queue may get:

```bash
sysctl kern.ipc.somaxconn
netstat -Lan
```

```text
kern.ipc.somaxconn: 128
Current listen queue sizes (qlen/incqlen/maxqlen)
Listen         Local Address         
0/0/128        *.8080                 
```

`netstat -s -p tcp` cannot show an overflow on this laptop: every counter in it is 0, even `packet sent`.

## Investigation

No row has been tested yet; the evidence above already speaks against row 4. Each test runs on the same laptop, with k6 and the three services on it.

| # | Hypothesis | How to test it | Result |
|---|---|---|---|
| 1 | The queue of new connections is full: 200 connections arrive before the gateway accepts the first ones, and macOS resets those past 128 | Run the command with 100, 200 and 400 students, five times each, every time on a newly started gateway, and sample `netstat -Lan` every 100 ms. Resets only above 128 students, and with the queue at 128, confirm it | Open |
| 2 | A newly started gateway accepts connections more slowly, which is why 400 students passed in the measured runs | Five runs with 200 students, each on a newly started gateway, then five on a gateway that has already served 10,000 holds | Open. The first measured run with 400 students came about 100 s after the start, this one 14 s after it |
| 3 | The laptop was busy: these commands ran one after another, while the measured runs waited for 70 % idle CPU | Repeat the fresh start of row 2, waiting for an idle CPU before k6 starts | Open |
| 4 | The gateway accepts the connection and then closes it | The error k6 reports, and the gateway log | Unlikely: k6 failed in `connect`, before it sent a request, and the gateway logged nothing |

## Root cause

Not known yet.

## Resolution

None yet. The fix depends on which row is confirmed, because a longer queue, a client that opens its connections over a few seconds and a warmed-up gateway each address another one. The queue limit of the machine that will serve real students is a separate question: the 128 here is a macOS setting.

## Lessons

To be written once the cause is known.
