# sdk

The TypeScript software development kit (SDK) that a school's pages use to call Slot Gate for one student. For school developers, and for anyone who changes how browsers reach Slot Gate.

## Why it exists

ADR-0009 proposes that each school builds its own pages and calls the gateway from the browser with a ticket for one student. The contracts describe the paths behind the gateway and the identity header the gateway sets, so a client generated from them would call the wrong paths. The SDK holds the calls a browser makes, typed from the schemas of the contracts.

## API and events

`createSlotGateClient({ baseUrl, getTicket })` returns a client, and every call sends `Authorization: Bearer <ticket>` to the gateway.

| Call | Gateway path | Contract operation |
|---|---|---|
| `listSections()` | `GET /api/seat-inventory/sections` | `listSections` in the [seat inventory contract](../contracts/openapi/seat-inventory/seat-inventory.openapi.yaml) |

A call rejects with one of two errors:

| Error | When | Carries |
|---|---|---|
| `SlotGateApiError` | Slot Gate answers with an error response | `status`, and the `code` and `traceId` of the error contract |
| `SlotGateTransportError` | No readable answer arrives | `code`: `SDK_NETWORK_FAILURE` or `SDK_UNREADABLE_RESPONSE` |

A call given an aborted `signal` rejects with the reason of that signal, and a call whose `getTicket` rejects fails with the error of `getTicket`, since both come from the caller.

## Configuration

| Option | Meaning |
|---|---|
| `baseUrl` | The `http` or `https` address of the gateway; a path prefix is kept |
| `getTicket` | Returns the ticket of the student on the page, usually from the school's own server |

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
