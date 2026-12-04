# ADR-0012: Issue student tickets to school servers that present an API key

## Status

Proposed

## Context

Under [ADR-0009](0009-serve-schools-through-an-api-and-an-sdk.md), a school's server asks Slot Gate for a short-lived ticket for one student ID, and the student's browser uses that ticket through the software development kit (SDK). A school server has no way yet to prove who it is, and `auth-service` issues tokens only after a sign-in with an email and a password.

Constraints:

- The gateway verifies every token with the public key from the JWKS of `auth-service` and the audience `gateway` ([ADR-0003](0003-use-jwt-rsa.md)), so a ticket that works without gateway changes is a JWT signed with RS256.
- Slot Gate keeps the student ID only, never a school's student code ([ADR-0009](0009-serve-schools-through-an-api-and-an-sdk.md)), and an ID is a UUID (API-11).
- A school server is a program that keeps its credential in its configuration and sends it on every call.
- No school administrator account exists yet that could create a credential through an API.
- Every API and stored record must carry its tenant (CORE-11), and the tenant model is not decided yet.

Prediction, checked on 2026-12-04: the gateway reads every `Authorization: Bearer` header as a JWT and answers `401`, also on a path that needs no token. The gateway ran from `main` at `be2d231` with the `local` profile, and `auth-service` was stopped. Each row sent `POST /api/auth/student-tickets` with a student ID:

| Header | Status |
|---|---|
| None | `502` `GATEWAY_502`: forwarded to the stopped `auth-service` |
| `Authorization: Bearer sg_sandbox_<key>` | `401` `GATEWAY_401` |
| `X-Api-Key: sg_sandbox_<key>` | `502` `GATEWAY_502`: forwarded |

`GET /actuator/health` answered `200` without a header and `401` with the same `Authorization` header. The gateway logged `Invalid JWT serialization: Missing dot delimiter(s)` from `AuthenticationWebFilter`: the resource server decodes the header before the path rules apply.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| Credential of a school server | An API key: one random secret, sent on each call | OAuth 2 client credentials: a token request before every ticket request, for a call that already returns a token |
| Header | `X-Api-Key`: the gateway forwards it untouched | `Authorization: Bearer`: the gateway answers `401` before `auth-service` sees the key, as measured above |
| Stored form | SHA-256 of the key: one indexed lookup finds it | bcrypt: slow against guessed passwords, not random keys, and salted, so no index finds a key by its hash. The key itself: whoever reads the table can call as the school. |
| Creating keys | A command of `auth-service`, run by the platform | An HTTP endpoint: it needs an administrator identity that does not exist yet |
| Student ID | A UUID from the school; a school without one derives a UUIDv5 from its own student code | The school's student code: Slot Gate would hold a real identifier |

## Decision

Authenticate a school server by an API key in the `X-Api-Key` header, never in `Authorization`, and give it student tickets in exchange:

- A key is `sg_sandbox_` or `sg_live_`, followed by 32 bytes from a cryptographically secure random generator in base64url without padding.
- `auth-service` stores for each key only its ID, its environment, the SHA-256 of the whole key, the environment prefix with the first 6 characters after it, its creation time and its revocation time.
- The command `create-api-key --environment sandbox` of `auth-service` prints a new key once and stores its hash. The command `revoke-api-key <id>` revokes one. No HTTP endpoint creates or revokes a key.
- `POST /api/v1/auth/student-tickets`, exposed as `/api/auth/student-tickets`, takes `{ "studentId": "<uuid>" }` and answers `201` with `{ "ticket", "expiresAt" }`.
- The gateway forwards it without a token, as every `/api/auth/**` path, and `auth-service` checks the key.
- A ticket is a JWT signed with RS256 by the current key of `auth-service`, valid for 15 minutes like an access token today. Its claims are `iss`, `sub` set to the student ID, `aud` set to `gateway`, `iat`, `exp` and `jti`.
- A missing, wrong or revoked key gets the same `401` with `API_KEY_INVALID`, so a caller learns nothing about which keys exist.
- A repeated call issues another ticket and changes nothing else.

## Consequences

Better:

- The gateway verifies tickets as it verifies tokens today, with no change.
- A copy of the key table gives nobody a working key.
- A key cannot be created from outside the platform.

Worse:

- Whoever holds a key gets a ticket for any student ID until the key is revoked. Slot Gate cannot tell whether that student signed in at the school.
- A key and a ticket name no school until the tenant decision, against CORE-11. That decision adds a school to every key and a claim to the ticket, an addition under API-22.
- A ticket cannot be revoked, so a stolen ticket works until it expires, up to 15 minutes later.
- The `401` does not say whether a key is missing, wrong or revoked, so a school learns that its key was revoked from the platform, not from the response.
- The environment only labels a key, and nothing yet keeps sandbox keys away from live data.
- Only someone with a shell on `auth-service` and its database can create a key; schools cannot serve themselves.

To watch: the count of `API_KEY_INVALID` answers, which rises when someone guesses keys or a school still uses a revoked key.
