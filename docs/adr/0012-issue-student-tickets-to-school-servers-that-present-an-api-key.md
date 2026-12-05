# ADR-0012: Issue student tickets to school servers that present an API key

## Status

Proposed

## Context

Under [ADR-0009](0009-serve-schools-through-an-api-and-an-sdk.md), a school's server asks Slot Gate for a short-lived ticket for one student ID, and the student's browser uses it through the software development kit (SDK). A school server has no way yet to prove who it is, and `auth-service` issues tokens only after a sign-in with an email and a password.

Constraints:

- The gateway verifies every token against the JWKS of `auth-service` and the audience `gateway` ([ADR-0003](0003-use-jwt-rsa.md)), so a ticket is a JWT signed with RS256.
- The gateway passes on only the `sub` of a token, so a token from `POST /api/v1/auth/register`, open to any email, holds seats like a student's.
- Slot Gate keeps the student ID only, never a school's student code ([ADR-0009](0009-serve-schools-through-an-api-and-an-sdk.md)), and an ID is a UUID (API-11).

Measured on 2026-12-04, with the gateway from `main` at `be2d231` on the `local` profile and `auth-service` stopped: `POST /api/auth/student-tickets` with `X-Api-Key: sg_sandbox_<key>` got `502` `GATEWAY_502`, so the gateway forwarded it. With `Authorization: Bearer sg_sandbox_<key>` it got `401` `GATEWAY_401`: the gateway decodes every `Bearer` value as a JWT before its path rules apply.

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| Credential of a school server | An API key: one random secret, sent on each call | OAuth 2 client credentials: a token request before each ticket request, which already returns a token |
| Header | `X-Api-Key`: the gateway forwards it untouched | `Authorization: Bearer`: the gateway answers `401` first, as measured above |
| Stored form | SHA-256 of the key: one indexed lookup finds it | bcrypt: slow to protect weak passwords, but a random key of 256 bits is not weak, and salted, so no index finds a key by its hash |
| Creating keys | A command of `auth-service`, run by the platform | An HTTP endpoint: it needs an administrator identity that does not exist yet |
| Student ID | A UUID, or a UUIDv5 of the student code under a random namespace of the school's own, kept secret | A known or shared namespace: 8-digit codes have 100,000,000 values, few enough to hash all and map IDs back, and two schools would share IDs |
| Mark of a student ticket | `scope` set to `student`, a claim of [RFC 8693](https://www.rfc-editor.org/rfc/rfc8693#section-4.2) | A claim of our own: the same check under a name no standard defines |
| Renewal | At Slot Gate, against a ticket that has not expired | At the school's server: 20,000 tickets issued before a registration round opens expire together, a second peak there |

## Decision

Authenticate a school server by an API key in the `X-Api-Key` header, never in `Authorization`, and give it student tickets in exchange:

- A key is `sg_sandbox_` or `sg_live_`, then 32 secure random bytes in base64url without padding.
- `auth-service` stores for each key only its ID, environment, SHA-256, creation and revocation times, and its prefix with the next 6 characters. The prefix lets an operator tell keys apart without seeing them.
- The commands `create-api-key --environment sandbox` and `revoke-api-key <id>` of `auth-service` create a key, printed once, and revoke one. No HTTP endpoint does either.
- `auth-service` checks a key, and on renewal a ticket, as it checks a password at `/login`: it verifies a proof instead of trusting an identity, so CORE-12 holds.
- No service writes `X-Api-Key` to a log. Not every log path of the gateway has been checked yet.
- `POST /api/v1/auth/student-tickets`, exposed without a token as `/api/auth/student-tickets`, issues a ticket for a student ID. It answers `200`, not `201`, because nothing is stored.
- A missing or wrong key gets `401` `API_KEY_INVALID`, and a revoked key `401` `API_KEY_REVOKED`, since nobody guesses a key of 256 bits.
- A ticket is signed by the current key of `auth-service`. Its claims are `iss`, `sub` (the student ID), `aud` (`gateway`), `scope` (`student`), `azp` (the key's ID), `auth_time`, `iat`, `exp` and `jti`.
- On every operation whose contract declares a student caller, the gateway accepts only a token whose `scope` holds `student`.
- A ticket lasts 15 minutes. `POST /api/v1/auth/student-ticket-renewals` takes an unexpired ticket in `Authorization` and answers `200` with a new one.
- A renewed ticket copies `auth_time`, the time of the first ticket, and never lasts past 2 hours after it. Assumption: neither duration was measured; 15 minutes copies `access-token-exp`.
- On renewal, `auth-service` checks the ticket itself: its signature, `exp`, the limit from `auth_time`, and that the key in `azp` is not revoked.
- Assumption: the gateway forwards `Authorization` to `auth-service`, because that route removes no header.
- The SDK renews a ticket when about 5 minutes are left, with jitter and backoff.
- A repeated call to either endpoint issues another ticket and changes nothing else.

## Consequences

Better:

- Only a ticket that a school asked for holds seats; a token from `/register` no longer does.
- A copy of the key table gives nobody a working key.
- A school's server sees one ticket request per student session.
- When a key leaks, `azp` and `jti` trace its tickets and their holds, once requests log both.

Worse:

- Whoever holds a key gets a ticket for any student ID until the key is revoked, and Slot Gate cannot tell whether that student signed in.
- A key and a ticket name no school, against CORE-11, until the tenant decision adds one to both under API-22.
- A leaked ticket works until 2 hours after its `auth_time`, unless its key is revoked.
- A school cannot stop one student in the middle of a session.
- The environment only labels a key, and nothing yet keeps sandbox keys away from live data.
- Only someone with a shell on `auth-service` and its database can create a key.

To watch: `API_KEY_INVALID` and `API_KEY_REVOKED` answers, and renewals, per minute.
