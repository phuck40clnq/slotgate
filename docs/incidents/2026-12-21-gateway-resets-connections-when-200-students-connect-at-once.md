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

In a load test of 200 students, 3 of the 200 connections to the gateway were reset before a request was sent. The students had not competed for a seat yet, and the section they competed for later was filled exactly. The queue of new connections on port 8080 holds 128 on this laptop, and tests confirm that macOS resets some connections of a burst that overflows it. Why the gateway emptied the queue too slowly in that run is still open.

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
| 07:44 to 08:12 | Bursts of connections to a plain listener and to new gateways repeat the reset |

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

The tests ran on the same laptop with bursts of connections that one program opens at the same moment. The gateway ran alone, from the jar of `b4dd3fb`.

| # | Hypothesis | How it was tested | Result |
|---|---|---|---|
| 1 | The queue of new connections is full: 200 connections arrive before the gateway accepts the first ones, and macOS resets those past 128 | Bursts of 100 to 200 connections to a listener with a queue of 128. Bursts of 100 and 200 to new gateways; the first 11 of them with samples of `netstat -Lan` | Confirmed that an overflow causes resets. No burst of 128 or fewer was reset, on the listener or on a gateway. Of 11 bursts of 200 to a new gateway, 4 were, and the queue was at 128 in all 3 of them that were sampled |
| 2 | A newly started gateway accepts connections more slowly, which is why 400 students passed in the measured runs | New gateways that got a burst of 200 at once, after 3,000 requests over 10 connections, or after a burst of 100; 5 runs each | Open. 1 of 5 new gateways reset a connection, and 0 of 5 in both other groups, which is too few to tell them apart |
| 3 | The laptop was busy: these commands ran one after another, while the measured runs waited for 70 % idle CPU | The same burst of 200 to new gateways at two loads | Open, and likely to matter. At a load average of 32 to 46, noted for 5 of 6 bursts, 3 of the 6 were reset. At 8 to 16, 1 of 5 was |
| 4 | The gateway accepts the connection and then closes it | The error k6 reports, and the gateway log | Unlikely: k6 failed in `connect`, before it sent a request, and the gateway logged nothing |

The gateway of the incident had served 2,200 holds before the burst, over 10 connections. Having served requests is therefore not enough to prevent the resets.

The program of rows 1 and 2, saved as `bursts.py`:

```python
import asyncio, collections, errno, http.client, re, socket, subprocess, sys, threading

def answer(failure):
    return "no answer in 5 s" if isinstance(failure, asyncio.TimeoutError) else errno.errorcode[failure.errno]

async def burst(port, count, accept_after=None):
    loop, opened = asyncio.get_running_loop(), []

    async def accept(listener):
        await asyncio.sleep(accept_after)
        while True:
            opened.append((await loop.sock_accept(listener))[0])

    async def connect():
        client = socket.socket()
        client.setblocking(False)
        opened.append(client)
        try:
            await asyncio.wait_for(loop.sock_connect(client, ("127.0.0.1", port)), 5)
            return "connected"
        except (asyncio.TimeoutError, OSError) as failure:
            return answer(failure)

    if accept_after is not None:
        listener = socket.create_server(("127.0.0.1", 0), backlog=128)
        listener.setblocking(False)
        port, accepting = listener.getsockname()[1], asyncio.ensure_future(accept(listener))
        opened.append(listener)
    answers = collections.Counter(await asyncio.gather(*[connect() for _ in range(count)]))
    if accept_after is not None:
        accepting.cancel()
    for each in opened:
        each.close()
    return answers

def request(port, count):
    def ask():
        connection = http.client.HTTPConnection("127.0.0.1", port)
        for _ in range(count // 10):
            connection.request("GET", "/actuator/health")
            connection.getresponse().read()
        connection.close()
    threads = [threading.Thread(target=ask) for _ in range(10)]
    [each.start() for each in threads]
    [each.join() for each in threads]

if sys.argv[1] == "listener":
    for count in map(int, sys.argv[3:]):
        bursts = [asyncio.run(burst(0, count, float(sys.argv[2]))) for _ in range(10)]
        print(count, sum(each["ECONNRESET"] > 0 for each in bursts), dict(sum(bursts, collections.Counter())))
else:
    port, results = int(sys.argv[1]), []
    for step in sys.argv[2:]:
        if step.startswith("r"):
            request(port, int(step[1:]))
        else:
            results.append(f"{step} at once: {dict(asyncio.run(burst(port, int(step))))}")
    print(" ".join(sys.argv[2:]), "|", "; ".join(results), flush=True)
```

Row 1, a listener that starts to accept 0.1 s after the burst, then one that does not accept during the burst. The columns are the connections at once, the bursts of 10 with a reset, and the results of all connections. The number of resets depends on the moment. In other runs, 0 to 9 bursts of 10 had a reset at 160 and 200, and always 0 at 100 and 128.

```bash
python3 bursts.py listener 0.1 100 128 160 200
python3 bursts.py listener 60 100 200
```

```text
100 0 {'connected': 1000}
128 0 {'connected': 1280}
160 3 {'connected': 1597, 'ECONNRESET': 3}
200 4 {'connected': 1870, 'ECONNRESET': 130}
100 0 {'connected': 1000}
200 1 {'connected': 1280, 'no answer in 5 s': 719, 'ECONNRESET': 1}
```

Row 2, where `r3000` is 3,000 requests over 10 connections and a number is a burst. Each line had a gateway of its own, started with this command. The prediction was that the first two groups reset about as often as each other, in half of the runs, and it was wrong:

```bash
PORT=18080 SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:1/jwks java -Xmx256m -jar services/gateway-service/target/gateway-service-0.0.1.jar
python3 bursts.py 18080 r3000 200
```

```text
round 1, load 15.95: 200 | 200 at once: {'connected': 200}
round 1, load 12.00: r3000 200 | 200 at once: {'connected': 200}
round 1, load 9.31: 100 200 | 100 at once: {'connected': 100}; 200 at once: {'connected': 200}
round 2, load 7.60: 200 | 200 at once: {'connected': 200}
round 2, load 12.20: r3000 200 | 200 at once: {'connected': 200}
round 2, load 14.82: 100 200 | 100 at once: {'connected': 100}; 200 at once: {'connected': 200}
round 3, load 14.97: 200 | 200 at once: {'connected': 199, 'ECONNRESET': 1}
round 3, load 12.31: r3000 200 | 200 at once: {'connected': 200}
round 3, load 12.22: 100 200 | 100 at once: {'connected': 100}; 200 at once: {'connected': 200}
round 4, load 10.17: 200 | 200 at once: {'connected': 200}
round 4, load 9.50: r3000 200 | 200 at once: {'connected': 200}
round 4, load 9.91: 100 200 | 100 at once: {'connected': 100}; 200 at once: {'connected': 200}
round 5, load 7.67: 200 | 200 at once: {'connected': 200}
round 5, load 10.56: r3000 200 | 200 at once: {'connected': 200}
round 5, load 9.52: 100 200 | 100 at once: {'connected': 100}; 200 at once: {'connected': 200}
```

Rows 1 and 3, an earlier program that also sent a `GET /actuator/health` on each connection and sampled the queue. Its 3,000 requests were 30 bursts of 100 new connections, so they do not separate requests from connections:

```text
start 1, first requests, 200 at once: {'ECONNRESET in connect': 6, 'ok': 194}, longest queue seen 128, 2.1 s
start 1, after 3,000 requests, 100 at once: {'ok': 100}, longest queue seen 100, 0.5 s
start 1, after 3,000 requests, 128 at once: {'ok': 128}, longest queue seen 2, 0.3 s
start 1, after 3,000 requests, 200 at once: {'ok': 200}, longest queue seen 2, 0.7 s
start 1, after 3,000 requests, 200 at once: {'ok': 200}, longest queue seen 0, 0.5 s
start 1, after 3,000 requests, 200 at once: {'ok': 200}, longest queue seen 2, 0.6 s
start 1, after 3,000 requests, 400 at once: {'ok': 400}, longest queue seen 1, 1.5 s
start 1, after 3,000 requests, 400 at once: {'ok': 400}, longest queue seen 2, 1.5 s
new gateway 1, load 57, 100 at once: {'ok': 100}, longest queue seen 84, 1.5 s
new gateway 2, load 46, 200 at once: {'ECONNRESET in connect': 6, 'ok': 194}, longest queue seen 128, 1.6 s
new gateway 3, load 41, 100 at once: {'ok': 100}, longest queue seen 84, 1.3 s
new gateway 4, load 33, 200 at once: {'ok': 200}, longest queue seen 128, 1.5 s
new gateway 5, load 34, 100 at once: {'ok': 100}, longest queue seen 84, 2.2 s
new gateway 6, load 32, 200 at once: {'ECONNRESET in connect': 15, 'ok': 185}, longest queue seen 128, 1.2 s
new gateway 7, load 26, 100 at once: {'ok': 100}, longest queue seen 84, 0.8 s
new gateway 8, load 35, 200 at once: {'ok': 200}, longest queue seen 88, 2.9 s
new gateway 9, load 41, 100 at once: {'ok': 100}, longest queue seen 84, 1.0 s
new gateway 10, load 39, 200 at once: {'ok': 200}, longest queue seen 128, 1.5 s
```

## Root cause

Not known in full. The resets come from a burst that overflows the queue of new connections, which holds 128 on macOS, and the load test opens 200 connections at once. The gateway emptied the queue in time in earlier runs with up to 400 students. Why it did not in that run is not known.

## Resolution

None yet. The proposed fix is in the load test: its students open their connections spread over the first seconds of the warm-up. The contention itself runs on open connections, so this does not change what the test checks.

The machine that serves real students is a separate question. The 128 is a macOS setting, and how that machine treats a full queue is not tested.

## Lessons

To be written once the fix is in place.
