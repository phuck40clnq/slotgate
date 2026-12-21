# Slot Gate

[![verify](https://github.com/phuck40clnq/slotgate/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/phuck40clnq/slotgate/actions/workflows/verify.yml) ![Java 21](https://img.shields.io/badge/Java-21-b07219) ![Spring Boot](https://img.shields.io/badge/Spring_Boot-6db33f) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169e1) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6)

Course registration that never gives out more seats than a section has, even when hundreds of students press at the same moment. For anyone who evaluates, builds or runs it.

[Open the live demo](https://slotgate-demo.pages.dev). The sign-in page lists the test accounts. The first visit can take a few minutes while the free servers wake up.

![Two students on the section list of the demo school, both seeing section SIM402 1 as full](docs/images/live-seats.png)

The student on the right takes the last seat. The page on the left shows it about a second later, without a click.

## How it works

```mermaid
flowchart LR
    student([Student]):::person

    subgraph school ["<b>The school builds</b>"]
        direction TB
        pages["<b>School website</b><br/>uses the Slot Gate software<br/>development kit (SDK)"]:::schoolBox
        server["<b>School server</b><br/>keeps the student accounts"]:::schoolBox
    end

    subgraph slotgate ["<b>Slot Gate runs</b>"]
        direction LR
        gateway["<b>Gateway</b><br/>the only way in"]:::slotgateBox
        auth["<b>Auth service</b><br/>issues student tickets"]:::slotgateBox
        seats["<b>Seat inventory service</b><br/>never over capacity"]:::main
        authdb[("Auth<br/>database")]:::store
        seatsdb[("Seat<br/>database")]:::store
    end

    student --> pages
    pages -->|"① Sign in"| server
    server -->|"② Get a student ticket"| gateway
    pages ==>|"③ Hold and confirm a seat"| gateway
    gateway -.->|"④ Seats left, live"| pages
    gateway --> auth --> authdb
    gateway ==> seats ==> seatsdb

    classDef person fill:#1f2937,stroke:#1f2937,color:#ffffff
    classDef schoolBox fill:#fef3c7,stroke:#d97706,color:#1f2937
    classDef slotgateBox fill:#dbeafe,stroke:#1d4f91,color:#1f2937
    classDef main fill:#1d4f91,stroke:#1d4f91,color:#ffffff
    classDef store fill:#e5e7eb,stroke:#6b7280,color:#1f2937
    style school fill:none,stroke:#d97706,stroke-dasharray:5 5
    style slotgate fill:none,stroke:#3b82f6,stroke-dasharray:5 5
```

A school keeps its website and its student accounts. Slot Gate handles the part that breaks on opening day: handing out seats. The thick line is the path of a seat. The [architecture overview](docs/architecture/overview.md) has every service.

## What it guarantees

- 200 students want 10 seats at once: exactly 10 get one.
- One student presses 200 times at once: one seat is held.
- A student confirms while the hold expires: the seat is confirmed or given back, never both.

[Integration tests](services/seat-inventory-service/src/test/java/com/example/seatinventory/application/usecase/) check all three on every change.

## What runs today

- Students hold a seat, confirm it, or lose it after 5 minutes.
- Seats left change on open pages without a reload.

All data is simulated, based on public regulations; none is real personal data.

## Components

| Component | Port | What it does |
|---|---|---|
| [`gateway-service`](services/gateway-service/README.md) | 8080 | The only public entry: checks tokens and routes requests |
| [`auth-service`](services/auth-service/README.md) | 8082 | Student tickets, signed tokens and their public keys |
| [`user-service`](services/user-service/README.md) | 8083 | User profiles; consumes `UserRegistered` |
| [`seat-inventory-service`](services/seat-inventory-service/README.md) | 8084 | Sections, seat holds and live seat counts |
| [`test-service`](services/test-service/README.md) | 6868 | Sandbox for routing, contract and event experiments |
| [`contracts/`](contracts/README.md) | | OpenAPI and Avro contracts between services and clients |
| [`platform/java/`](platform/java/README.md) | | Shared build baseline of Java services |
| [`platform/typescript/`](platform/typescript/README.md) | | Shared compiler configuration of TypeScript packages |
| [`templates/spring-boot-service/`](templates/spring-boot-service/README.md) | | Template every Java service is copied from |
| [`sdk/`](sdk/README.md) | | TypeScript SDK for a school's pages |
| [`examples/demo-school/`](examples/demo-school/README.md) | 3000, 3001 | Fictional school that uses the SDK |
| [`infrastructure/postgres/`](infrastructure/postgres/README.md) | 5432 | One PostgreSQL database and role per service |
| [`infrastructure/kafka/`](infrastructure/kafka/README.md) | 9092, 8081, 2181 | Kafka, Schema Registry and ZooKeeper |
| [`infrastructure/load-tests/`](infrastructure/load-tests/README.md) | | Load tests with k6 |

## Getting started

Requirements: Java 21, Maven 3.9 or later, and PostgreSQL 14 or later on `localhost:5432`. Node 24.15 or later and pnpm 11 build the TypeScript packages, and Docker with Compose is needed only to run Kafka.

1. Install the shared build files, which services inherit and no repository publishes:

   ```bash
   mvn -f platform/java/java-bom/pom.xml install
   mvn -f platform/java/java-parent/pom.xml install
   ```

2. Create one database and role per service, once:

   ```bash
   psql -d postgres -f infrastructure/postgres/create-service-databases.sql
   ```

3. Generate the JWT key pair of `auth-service`, once per machine; both files stay out of git:

   ```bash
   mkdir -p services/auth-service/src/main/resources/keys
   cd services/auth-service/src/main/resources/keys
   openssl genpkey -algorithm RSA -out private.pem -pkeyopt rsa_keygen_bits:2048
   openssl rsa -pubout -in private.pem -out public.pem
   cd -
   ```

4. Run a service with the `local` profile:

   ```bash
   cd services/auth-service
   SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run
   ```

5. Start Kafka, Schema Registry and ZooKeeper for the services that publish or consume events:

   ```bash
   docker compose -f infrastructure/kafka/docker-compose.yml up -d
   ```

6. Install, build and check the TypeScript packages:

   ```bash
   pnpm install
   pnpm run verify
   ```

## Documentation

- [Product](docs/core/product.md) and [core rules](docs/core/rules.md): what Slot Gate is, and what no change may break
- [Contributing](CONTRIBUTING.md): issues, branches, commits and pull requests
- [Standards](docs/standards/): coding, testing, services, APIs, events, Java, TypeScript and [documentation](docs/README.md)
- [Guides](docs/guides/): adding a service
- [Architecture decision records](docs/adr/README.md)
- [Incidents](docs/incidents/README.md)
- [Product requirements](docs/prd-2026-10-17.pdf), in Vietnamese, as first agreed with the supervisor

## Origin

Slot Gate is the course project of Technology Project (Dự án Công nghệ) 2026 at VNU University of Engineering and Technology. Its code and documents started from [LearnEventDrivenArchitecture](https://github.com/phuck40clnq/LearnEventDrivenArchitecture) at commit `efff362`, without that history.
