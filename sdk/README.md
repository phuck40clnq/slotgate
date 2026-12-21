# sdk

The TypeScript software development kit (SDK) that a school's pages use to call Slot Gate for one student. For school developers, and for anyone who changes how browsers reach Slot Gate.

## Why it exists

ADR-0009 decides that each school builds its own pages and calls the gateway from the browser with a student ticket. The contracts describe the paths behind the gateway and the identity header the gateway sets, so a client generated from them would call the wrong paths. The SDK holds the calls a browser makes, typed from the schemas of the contracts.

## API and events

`createSlotGateClient({ baseUrl, getTicket })` returns a client, and every call sends `Authorization: Bearer <student-ticket>` to the gateway.

| Call | Gateway path | Contract operation |
|---|---|---|
| `listSections()` | `GET /api/seat-inventory/sections` | `listSections` in the [seat inventory contract](../contracts/openapi/seat-inventory/seat-inventory.openapi.yaml) |
| `streamSeatCounts()` | `GET /api/seat-inventory/seat-counts` | `streamSeatCounts` in the same contract |
| `reserveSeat(sectionId)` | `POST /api/seat-inventory/sections/{sectionId}/holds` | `reserveSeat` in the same contract |
| `confirmSeatHold(sectionId, holdId)` | `POST /api/seat-inventory/sections/{sectionId}/holds/{holdId}/confirmation` | `confirmSeatHold` in the same contract |
| `listStudentHolds()` | `GET /api/seat-inventory/me/holds` | `listStudentHolds` in the same contract |

`streamSeatCounts()` opens one stream of server-sent events and gives each event to a `for await` loop, which ends when Slot Gate ends the stream. A stream that stays silent for 45 seconds counts as a network failure. A page that follows the seats left does two things:

- It opens the next stream after a random wait of a few seconds, and none after `SEAT_STREAM_LIMIT_REACHED`.
- It aborts its stream through `signal` while it is hidden. Over HTTP/1.1, a browser opens at most [6 connections to one domain across all tabs](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events), and streams in hidden tabs would block every other call.

`serverNow()` makes no call. It estimates the time of Slot Gate from the `Date` header of the last answer from behind the gateway. A countdown to `expiresAt` then does not depend on the clock of the browser. The browser reads `Date` only when the gateway exposes it through cross-origin resource sharing (CORS).

A call rejects with one of two errors:

| Error | When | Carries |
|---|---|---|
| `SlotGateApiError` | Slot Gate answers with an error response | `status`, and the `code` and `traceId` of the error contract |
| `SlotGateTransportError` | No readable answer arrives | `code`: `SDK_NETWORK_FAILURE` or `SDK_UNREADABLE_RESPONSE` |

An aborted `signal` rejects a call with its reason, and a failing `getTicket` with its own error, since both come from the caller.

## Configuration

| Option | Meaning |
|---|---|
| `baseUrl` | The `http` or `https` address of the gateway; a path prefix is kept |
| `getTicket` | Returns a student ticket for the student on the page, usually from the school's own server |
| `now` | Returns the local time in milliseconds since the epoch; `Date.now` by default, and a fixed clock in tests |

## Run

Build the package into `dist/`, which a school's pages import by the name `@slotgate/sdk`:

```bash
pnpm install
pnpm --filter @slotgate/sdk run build
```

Regenerate the types in `src/generated/` after a contract changes, from the contracts listed in `redocly.yaml`:

```bash
pnpm --filter @slotgate/sdk run generate
```

## Test

```bash
pnpm --filter @slotgate/sdk run test
```

The tests call `fetch` against a local HTTP server that answers in the shape of the contract, and fail below the coverage floor of TEST-28.

## Details

- ADR-0010 decides the tools, and the TypeScript standard holds the rules of this code.
- `src/index.ts` is the only public entry; the files in `src/generated/` are never edited by hand.
- The package has no runtime dependency.
