# Authentication

How a caller proves who it is and how that identity reaches the services today, for anyone who changes `auth-service`, the gateway or a service that reads the caller. The rules it follows are CORE-12 and API-16.

## Flow

```mermaid
sequenceDiagram
    participant B as Student browser
    participant C as School server
    participant G as gateway-service
    participant A as auth-service
    participant S as Service
    C->>G: POST /api/auth/student-tickets with X-Api-Key and a student ID
    G->>A: POST /api/v1/auth/student-tickets
    A-->>C: ticket, a signed JWT
    C-->>B: ticket
    B->>G: GET /api/seat-inventory/me/holds with Authorization Bearer ticket
    G->>A: GET /oauth2/jwks when it needs the public key
    G->>G: verify signature, expiry and audience
    G->>S: GET /api/v1/seat-inventory/me/holds with X-Internal-User-Id
```

## Endpoints of `auth-service`

| Endpoint | What it does |
|---|---|
| `POST /api/v1/auth/student-tickets` | Checks the API key of a school's server, returns a ticket for one student ID |
| `POST /api/v1/auth/register` | Creates a user with a BCrypt hash of the password, publishes `UserRegistered`, returns an access token |
| `POST /api/v1/auth/login` | Checks the password, publishes `UserLoggedIn`, returns an access token |
| `GET /oauth2/jwks` | Serves the public key as a JSON Web Key Set |

`auth-service` opens `register` and `login` in the `local` profile only, because anyone could register on a public address. It accepts nothing else but ticket requests, the key set, `GET /actuator/health` and `HEAD /actuator/health`. It answers every other path or method with `404` `RESOURCE_NOT_FOUND`, so it reveals nothing that exists there.

## Tokens

The token of a user who signs in with a password and a student ticket have these properties in common:

| Property | Value |
|---|---|
| Format | JWT signed with RS256 |
| Key | One RSA key pair, generated once per machine as the root `README.md` describes, with one fixed key ID and no rotation |
| `iss` | The value of `OAUTH_JWK_SET_URI` |
| `sub` | The ID of the user or the student |
| `aud` | `gateway` |
| `iat` and `exp` | The time of issue, and 900 s later |
| Permissions | None: the token says who the caller is, not what it may do |

A student ticket also carries `scope`, `azp`, `tenant`, `auth_time` and `jti`, which the [auth contract](../../contracts/openapi/auth/auth.openapi.yaml) describes. The gateway does not check them yet, and no ticket can be renewed.

## Verification at the gateway

- The gateway checks the signature against the key set at `OAUTH_JWK_SET_URI`, the expiry, and the audience `gateway`. It does not check the issuer.
- Every `OPTIONS` request, `GET /actuator/health`, `HEAD /actuator/health`, and every request to `/api/auth/**` or `/api/test/**`, passes without a token.
- Any other request without a valid token is rejected with `401`.
- `POST /api/seat-inventory/sections` is rejected with `403` even with a valid token, because a token names a student and a student must not open a section.
- On a request with a valid token, the gateway sets `X-Internal-User-Id` to the `sub` claim, replacing any value the client sent.
- On a request to `/api/auth/**` or `/api/test/**`, which needs no token, the gateway removes any `X-Internal-User-Id` the client sent.

## In the services

`auth-service` and `seat-inventory-service` first check that the request carries the secret of the gateway, because `X-Internal-User-Id` proves nothing when a caller can skip the gateway ([ADR-0021](../adr/0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)).

A service reads the caller only from `X-Internal-User-Id` and never sees a password or a token. Each service decides from its own data what the caller may do, because tokens carry no permissions.

## Details

- [ADR-0003](../adr/0003-use-jwt-rsa.md): why tokens are JWTs signed with RSA
- [ADR-0012](../adr/0012-issue-student-tickets-to-school-servers-that-present-an-api-key.md): why a school's server gets tickets for an API key
- [`auth-service`](../../services/auth-service/README.md) and [`gateway-service`](../../services/gateway-service/README.md)
