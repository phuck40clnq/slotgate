# gateway-service

The only public entry of Slot Gate: it routes client requests to the services, verifies their token and passes on the caller's identity. For anyone who adds a route or changes how requests enter the platform.

## Why it exists

CORE-12 makes the gateway the only public entry, so token checks, identity, cross-origin rules and the error format are enforced in one place, and the services stay private. It holds no business logic and no state, and forwards each request to one service, so more instances can be added under load.

## API and events

| Public path | Forwarded to | Token |
|---|---|---|
| `/api/auth/**` | `auth-service` at `/api/v1/auth/**` | Not required |
| `/api/user/**` | `user-service` at `/api/v1/user/**` | Required |
| `/api/seat-inventory/**` | `seat-inventory-service` at `/api/v1/seat-inventory/**` | Required |
| `/api/test/**` | `test-service` at `/api/v1/test/**` | Not required |

- Token checks, the paths that pass without a token or are refused, and the `X-Internal-User-Id` header work as [authentication](../../docs/architecture/authentication.md) describes.
- Every forwarded request carries `GATEWAY_SECRET` in `X-Internal-Gateway-Secret`, replacing any value the client sent, so a service refuses whoever skips the gateway ([ADR-0021](../../docs/adr/0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)).
- Sections are opened on `seat-inventory-service` itself, not through the gateway, as [its README](../seat-inventory-service/README.md) shows.
- Every request keeps the `X-Request-Id` it arrives with, or gets a new UUID; the service and the client both receive it in `X-Request-Id`.
- Every error, including token, routing and network errors, is answered as an `ErrorResponse` whose `traceId` is that request ID.
- Cross-origin requests are accepted from the origins in `CORS_ALLOWED_ORIGINS`, with the methods `GET`, `POST`, `PUT`, `DELETE` and `OPTIONS`, the headers `Authorization` and `Content-Type`, and credentials. Their responses expose `Date` to the page; it comes from the service, because the gateway's own responses carry no `Date`.
- The gateway publishes and consumes no event.

## Configuration

| Variable | Meaning |
|---|---|
| `SERVICE_NAME` | Name in logs; defaults to `gateway-service` |
| `PORT` | HTTP port; defaults to `8080` |
| `SPRING_PROFILES_ACTIVE` | `local` sends each route to the fixed local port of its service |
| `AUTH_SERVICE_URL`, `SEAT_INVENTORY_SERVICE_URL` | Address of each service as `https://host[:port]`; plain `http` stops the gateway at start-up, except on `localhost`. Required outside `local`, where the routes of `user-service` and `test-service` answer `503` |
| `OAUTH_JWK_SET_URI` | Key set of `auth-service`, such as `http://localhost:8082/oauth2/jwks` |
| `GATEWAY_SECRET` | The secret that every service behind the gateway checks; at least 32 characters, required outside `local`, whose default is public |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins, each `scheme://host[:port]` without a path or `*`; defaults to `http://localhost:3000`. A value of another form stops the gateway at start-up |

## Run

`auth-service` must run first, because the gateway reads its keys:

```bash
cd services/gateway-service
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run
```

## Test

```bash
cd services/gateway-service
./mvnw verify
```

The integration tests start the gateway on a random port, with stand-ins for `auth-service` and the services it routes to, so no other service needs to run:

- `SecurityConfigIT`: `GET /actuator/health` answers without a token, and `POST /api/seat-inventory/sections` gets `403` with a token and `401` without one, while `GET` on the same path still reaches the service; a path outside the routes, such as `/public/anything`, gets `401` without a token
- `IdentityPropagationFilterIT`: a service receives the token subject in `X-Internal-User-Id`, never a value the client sent
- `GatewaySecretFilterIT`: a service receives the secret of the gateway, never a value the client sent, and the client never receives it
- `RequestIdFilterIT`: the service and the client receive the request ID, and a token error and an unreachable service name it as `traceId`
- `CorsConfigIT`: a preflight passes from an origin in `CORS_ALLOWED_ORIGINS` and gets `403` from any other, and a forwarded response exposes the `Date` of the service

`ServerPortIT` starts the gateway without a web server or the `local` profile, and checks that it takes its port from `PORT`.

`CorsPropertiesTest` and `ServiceAddressConfigTest`, unit tests, check which values of `CORS_ALLOWED_ORIGINS` and which service addresses the gateway accepts.

## Details

- Routes and the addresses behind them: `src/main/resources/application.yml`, and the local ports in `application-local.yml`
- Public and refused paths: `config/SecurityConfig.java`
- Identity header: `filter/identity/IdentityPropagationFilter.java`
- Secret of the gateway: `filter/gatewaysecret/GatewaySecretFilter.java`
- Request ID: `filter/requestid/RequestIdFilter.java`
- Why tokens are JWTs signed with RSA: [ADR-0003](../../docs/adr/0003-use-jwt-rsa.md)
