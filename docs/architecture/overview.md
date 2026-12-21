# Architecture overview

How the components of Slot Gate work together today, for anyone changing more than one of them. Each component's README holds its own details.

## Components and connections

```mermaid
flowchart LR
    client([Client]) -->|/api/...| gateway[gateway-service :8080]
    gateway -->|/api/v1/auth| auth[auth-service :8082]
    gateway -->|/api/v1/user| user[user-service :8083]
    gateway -->|/api/v1/seat-inventory| seats[seat-inventory-service :8084]
    gateway -->|/api/v1/test| test[test-service :6868]
    gateway -.->|JWKS| auth
    auth -->|UserRegistered, UserLoggedIn| kafka{{Kafka and Schema Registry}}
    kafka -->|UserRegistered| user
    auth --- authdb[(slotgate_auth)]
    user --- userdb[(slotgate_user)]
    seats --- seatsdb[(slotgate_seat_inventory)]
```

## Request path

1. A client calls the gateway at `/api/<service>/...`.
2. The gateway verifies the JWT against the JWKS that `auth-service` serves at `/oauth2/jwks`, except on `/api/auth/**` and `/api/test/**`.
3. The gateway sets `X-Internal-User-Id` to the subject of the token and `X-Internal-Gateway-Secret` to the secret it shares with the services, rewrites the path to `/api/v1/<service>/...` and forwards the request.
4. `auth-service` and `seat-inventory-service` answer `403` to a request without that secret ([ADR-0021](../adr/0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)).
5. The service reads the caller only from `X-Internal-User-Id`, following CORE-12, and answers errors in the format of [the error contract](../../contracts/openapi/error/error.openapi.yaml).

## Two students and the last seat

Two students press at the same moment while one seat is left. The database takes the seat in one statement that also checks the capacity ([ADR-0005](../adr/0005-claim-seats-with-an-atomic-conditional-update.md)), so only one of them gets it. Both requests pass through the gateway, which the diagram leaves out.

```mermaid
sequenceDiagram
    participant a as Page of student A
    participant b as Page of student B
    participant seats as seat-inventory-service
    participant db as slotgate_seat_inventory

    par
        a->>seats: Hold a seat
    and
        b->>seats: Hold a seat
    end
    seats->>db: Take a seat for A if one is left
    db-->>seats: Taken
    seats->>db: Take a seat for B if one is left
    db-->>seats: None left
    seats-->>a: The seat is held
    seats-->>b: SECTION_FULL
    seats->>db: Read the seats left, once a second
    db-->>seats: 0
    par
        seats-->>a: 0 seats left
    and
        seats-->>b: 0 seats left
    end
```

A page on screen receives the new number over server-sent events, without a new request. When the service has reached its stream limit, a page keeps the numbers it loaded ([ADR-0019](../adr/0019-push-seats-left-to-pages-with-server-sent-events.md)).

## Events

Events are Avro records, defined in `contracts/avro/` and registered in Schema Registry, following the [event standard](../standards/events.md).

| Event | Topic | Producer | Consumers |
|---|---|---|---|
| `UserRegistered` | `auth-user-events` | `auth-service` | `user-service` |
| `UserLoggedIn` | `auth-security-events` | `auth-service` | None |

## Data

Each service with state owns one PostgreSQL database and role, following CORE-10:

| Service | Database | Schema changes |
|---|---|---|
| `auth-service` | `slotgate_auth` | Versioned migrations |
| `user-service` | `slotgate_user` | Generated from the entities at start-up; only validated in `prod` |
| `seat-inventory-service` | `slotgate_seat_inventory` | Versioned migrations |

`gateway-service` and `test-service` keep no state.

## Details

- [`gateway-service`](../../services/gateway-service/README.md)
- [Authentication](authentication.md)
- [Event standard](../standards/events.md)
- [Architecture decision records](../adr/README.md)
