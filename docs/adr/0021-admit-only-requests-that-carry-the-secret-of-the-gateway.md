# ADR-0021: Admit only requests that carry the secret of the gateway

## Status

Accepted

## Context

CORE-12 makes the gateway the only public entry, and lets a service trust the caller from `X-Internal-User-Id`. The rule assumes that nobody else can reach a service. On the development machine that holds, because every service listens on `localhost`.

It does not hold on the free plan of Render, where Slot Gate is deployed first. A free service [cannot receive private network traffic](https://render.com/docs/free), so each one has a public address and the gateway calls it over the internet. Whoever learns the address of `seat-inventory-service` can send any `X-Internal-User-Id`, and hold or confirm seats as any student. They can also open sections, which the gateway refuses to everyone.

Constraints:

- The check runs on the hot path, so it calls nothing and reads no database (CORE-14).
- Render checks `GET /actuator/health` without a header of ours, and the gateway reads `GET /oauth2/jwks` through a library that sends none.
- A secret comes from the environment, and never reaches the repository, a log or a browser (CORE-22, CODE-32).

Prediction: comparing one header adds no measurable time to a hold, since the median hold takes milliseconds and the comparison reads 64 bytes in memory.

## Options

- **A shared secret in a header, which the gateway adds and every service checks:** chosen. It needs one variable per service, works on any host, and costs one comparison per request.
- **A private network:** rejected for now. It is the better protection, because an attacker cannot connect at all, but on Render it needs a paid plan for every service.
- **Mutual Transport Layer Security (TLS):** rejected. Render ends TLS before the request reaches the service, so the service never sees a client certificate.
- **A list of allowed addresses:** rejected. Free services share their outgoing addresses with other customers of Render (assumption, not checked), so the list would admit strangers.
- **A signature over the identity headers and the time, made by the gateway for each request:** rejected for now. A stolen request could not be reused for another student, but requests already travel over TLS, and each service would need code for signing, clock differences and replays.
- **Each service verifies the student ticket itself:** rejected. Every service would need the JWKS and the rules for tickets, against CORE-12, and opening a section has no ticket.
- **Leave the services open and name it as a limit:** rejected. Anyone could act as any student, so no result of the deployment could be trusted.

## Decision

Give the platform one secret, in the variable `GATEWAY_SECRET` of the gateway and of every service behind it.

- The gateway sets `X-Internal-Gateway-Secret` on every request it forwards, replacing any value the client sent.
- The gateway calls every service by `https`, except on `localhost`, because the secret travels with each request.
- A service checks the header before any other part of the request, and compares in constant time.
- Without the right value, a service answers `403` with `GATEWAY_REQUIRED`, and logs the path and the request ID but never the value it received.
- `GET /actuator/health`, `HEAD /actuator/health` and `GET /oauth2/jwks` pass without the header: health tells only whether the service is up, and an uptime monitor asks for it with `HEAD`; the key set holds public keys. Every other path needs it, `GET /actuator/metrics` included.
- The secret has at least 32 characters, and the gateway or a service without one does not start. Only the `local` profile has a default, which is public and protects nothing.
- An operator who opens sections directly on `seat-inventory-service` sends the same header.
- The contracts describe what a caller sends through the gateway, so no operation lists this header. It is defined once in [`headers.openapi.yaml`](../../contracts/openapi/headers/headers.openapi.yaml).

The check adds to CORE-12 and changes nothing in it. On a host with a private network, the services move there and keep the check.

## Consequences

Better:

- Knowing the address of a service no longer lets anyone act as a student or open a section.
- A service refuses a request that skipped the gateway on every host, also after a mistake in the network settings.

Worse:

- One secret protects everything. Whoever reads it from one service can call all of them as any student.
- A service that is broken into can call the others, because the secret does not say which component sent the request.
- Changing the secret interrupts the platform: every service must restart with the new value, and requests fail until the last one has.
- The services still answer on the internet, so a flood of requests reaches them without passing the gateway.
- A new service that forgets the check is open. The template does not hold it yet, and must before the next service is created.
- `user-service` and `test-service` do not check the secret yet, so neither may be deployed.
- Calling a service by hand needs one more header, also on the development machine.

To watch: `GATEWAY_REQUIRED` answers. Many on one service mean that someone found its address, and many on all of them mean that the secret of the gateway is wrong.
