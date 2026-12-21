# ADR-0019: Push seats left to pages with server-sent events

## Status

Accepted

## Context

The demo school reads the seats left when its page loads, when the student returns to the window, and when a hold is refused. Between those moments the number stands still, so a section that shows seats may be full. [Product](../core/product.md) wants seats left shown within 2 s of a change.

Two accepted records stand in the way:

- [ADR-0016](0016-register-chosen-sections-in-one-submission-without-holds.md) says that scope item 6 "shows seats left instead of pushing them".
- [ADR-0017](0017-admit-students-through-a-waiting-room-service.md) rejects server-sent events for the queue position, because they mean 20,000 connections through the gateway.

Constraints:

- Holding a seat is the hot path, so pushing numbers must add no work to a hold.
- Every page goes through the gateway with a student ticket (CORE-12), and several instances of `seat-inventory-service` may run.

Asking again is expensive: 1,000 pages that each ask every 2 s send 500 requests per second. The gateway of [ADR-0011](0011-use-k6-for-load-tests.md) passed 259 holds per second.

A probe on 2026-12-21 checked that the gateway lets a stream through. The gateway of `07da01f` ran in front of a stand-in that sent one event per second. Both ran on the laptop of ADR-0011, whose load average was about 17 from other work:

| Case | Result |
|---|---|
| One stream | Each event arrived on its own, 1 to 9 ms after it was sent |
| No byte for 65 s | The stream stayed open |
| The page leaves | The gateway closed its connection to the service |
| The service dies | The page saw the connection break |
| 1,000 streams, 13 events each | All 13,000 events arrived, with a median (p50) of 1.0 ms and a p99 of 31.8 ms after they were sent |

Each event was 59 bytes. A real one is 109 bytes for one changed section, and about 7 kB for a first event with 100 sections. The probe shows that streams pass, not what they cost: the stand-in read no database, and nobody held seats.

Prediction: with one read per second, a change reaches a page after at most about 1 s and the delivery, inside the 2 s target. A load test checks it, and compares the p50 and p99 of holds with 0, 200 and 1,000 streams open.

## Options

How a page learns of a change:

- **Server-sent events:** chosen. One ordinary HTTP answer stays open, so the ticket check, routing and errors of the gateway work unchanged.
- **Asking again every few seconds:** rejected. Every page costs requests even when nothing changes.
- **WebSocket:** rejected. Pages send nothing on this connection. [Its browser constructor](https://websockets.spec.whatwg.org/#the-websocket-interface) takes no headers, so the ticket could not travel in `Authorization`. The software development kit (SDK) reads server-sent events with `fetch`, which sends that header, instead of [`EventSource`](https://html.spec.whatwg.org/multipage/server-sent-events.html#the-eventsource-interface), which cannot.

How an instance learns of a change:

- **Each instance reads the seats left once a second, while a stream is open:** chosen. It is one `SELECT` per second whatever the number of streams, and it touches no hold.
- **`LISTEN` and `NOTIFY` of PostgreSQL, an event through Kafka, or Redis:** rejected. Each adds work to every hold or a new dependency, to save one query per second.

How many streams an instance accepts:

- **A limit, 1,000 by default:** chosen. The probe reached 1,000, and nothing above it is measured.
- **No limit:** rejected. 20,000 connections are what ADR-0017 refused, and streams would compete with holds for memory and connections.

## Decision

Add `streamSeatCounts` to the [contract](../../contracts/openapi/seat-inventory/seat-inventory.openapi.yaml) of `seat-inventory-service`, with the caller and the sections of `listSections`.

- The first event holds every section, and each later one the sections that changed. An event gives the seats left, never a difference, so several changes can go out as one event, and a new stream needs no position to resume from.
- A stream keeps no database connection. A slow page skips to the newest numbers, and never delays another page.
- A stream ends after 5 minutes at most, because the gateway checks the ticket only when it opens. The page opens the next one after a random wait.
- Above the limit, the service answers `503` with `SEAT_STREAM_LIMIT_REACHED`. The page then keeps the list it loaded, can still hold a seat, and does not try again by itself.
- The limit, the pause between reads and the length of a stream are configuration.
- The numbers are for display. A seat is claimed only by the conditional update of [ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md), so streams neither prevent nor cause overselling.

This replaces the sentence of ADR-0016 quoted above, so scope item 6 keeps pushing seats left. ADR-0017 stands: the queue position is still read, and the limit answers its concern for seats left.

## Consequences

Better:

- A student sees a section fill up without reloading, and picks another one before a refusal.
- The cost of reading follows the number of instances, not the number of pages.

Worse:

- Students are not informed equally. One above the limit has the same right to a seat, but the numbers stand still until the page reads the list again. That student learns later that a section is full, and the 2 s target does not hold.
- A student who sees live numbers can lose them: a stream ends after 5 minutes, and the next one may find the limit reached.
- At the opening peak of 20,000 students, one instance informs 1,000 of them. Raising the limit needs a measurement first.
- Every stream holds a connection in the gateway, the service and the browser. Over HTTP/1.1 a browser opens [only 6 per address](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) for all tabs, so hidden pages close theirs.
- A page that vanishes keeps its place under the limit until a write to it fails.
- A number may be a second old, so a section that shows a seat can still answer `SECTION_FULL`.
