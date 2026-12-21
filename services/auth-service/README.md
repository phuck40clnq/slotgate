# auth-service

The service that issues the signed tokens the gateway verifies: student tickets for the API key of a school and, only in the `local` profile, tokens for password sign-ins. For anyone who changes who gets a token.

## Why it exists

Credentials stay in one service, so no other service ever sees a password. It owns credentials only; profiles belong to `user-service`, and permissions to each service.

## API and events

- The endpoints and the tokens are described in [authentication](../../docs/architecture/authentication.md).
- The [auth contract](../../contracts/openapi/auth/auth.openapi.yaml) describes the student tickets and the key set. Registration and sign-in have no contract, and `POST /api/v1/auth/student-ticket-renewals` is not built.
- Events, defined in `contracts/avro/auth/events/`:

| Event | Topic | Published when |
|---|---|---|
| `UserRegistered` | `auth-user-events` | A user registers |
| `UserLoggedIn` | `auth-security-events` | A user signs in |

The service consumes no event.

## Configuration

| Variable | Meaning |
|---|---|
| `SERVICE_NAME` | Name in logs; defaults to `auth-service` |
| `PORT` | HTTP port; defaults to `8082` |
| `SPRING_PROFILES_ACTIVE` | `local` for the local database, Kafka at `localhost:9092`, and registration and sign-in by password, which every other profile answers with `404` |
| `DB_NAME`, `DB_USER`, `DB_PASS` | Database `slotgate_auth`; only `local` has defaults, which match `infrastructure/postgres/` |
| `OAUTH_JWK_SET_URI` | Written into the `iss` claim of every token; required, without default |
| `SCHEMA_REGISTRY_URL` | Schema Registry; defaults to `http://localhost:8081` |

## Run

Generate the key pair once, as step 3 of the root [`README.md`](../../README.md#getting-started) shows, then:

```bash
cd services/auth-service
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run
```

Registering and signing in publish events, so they need Kafka and Schema Registry from [`infrastructure/kafka/`](../../infrastructure/kafka/README.md).

### API keys

The commands of [ADR-0012](../../docs/adr/0012-issue-student-tickets-to-school-servers-that-present-an-api-key.md) create and revoke the API key of a school's server. They start no web server and exit when done:

```bash
cd services/auth-service
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="create-api-key --tenant 4b8e2f1c-6a3d-4c7e-9f0b-1d2a3c4e5f60 --environment sandbox"
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="revoke-api-key <id>"
```

- `--tenant` takes the ID of the school's tenant, which every ticket of the key names. No service checks that the tenant exists yet.
- `--environment` takes `sandbox` or `live`.
- `create-api-key` prints the key once, alone on its line, and only to an interactive terminal, as [JAVA-44](../../docs/standards/java.md#logging) requires.
- The log line `API key created` never holds the key. Without a terminal, `create-api-key` creates no key and exits with `1`.
- The exit code is `0` when done, `1` when refused or failed, as with `API_KEY_NOT_FOUND`, and `2` for wrong arguments. Maven shows a code other than `0` in `Process terminated with exit code`.

## Test

```bash
cd services/auth-service
./mvnw verify
```

This needs no Docker: the integration tests start their own PostgreSQL ([ADR-0004](../../docs/adr/0004-run-integration-tests-on-embedded-postgresql.md)) and signing keys.

- `MigrationIT`: the service applies every migration at start-up
- `AuthUserPersistenceAdapterIT`: a user is found by email, and a second user with the same email is rejected
- `ApiKeyPersistenceAdapterIT`: an API key is found by its hash, also once revoked, and a second key with the same hash is rejected
- `ApiKeysTableIT`: the database rejects an inconsistent API key row, such as an active key without a tenant
- `DatabaseCredentialsIT`: `dev` and `prod` take the database and its credentials from the environment only
- `ApiKeyTenantMigrationIT`: a key made before keys had a tenant is revoked, and an earlier revocation keeps its time
- `StudentTicketControllerIT`: an active API key gets a ticket that the key set verifies; a missing or revoked key gets `401`, a wrong student ID `400`, and no key reaches the log
- `DatabaseUnavailableIT`: a ticket request gets `503` while the database is down
- `AuthControllerIT`: over HTTP, in `local`, an incomplete registration or sign-in gets `400` `INVALID_REQUEST` with its request ID; neither its body nor an email already registered is logged
- `RegisterUserServiceIT`: when two requests register one email, the log names the broken constraint, not the email
- `SecurityConfigIT`: outside `local`, only ticket requests, `GET /oauth2/jwks` and `GET /actuator/health` pass; every other path, `register` and `login` included, gets `404`, and no default user exists
- `ApiKeyCommandsIT`: without a terminal, `create-api-key` refuses and stores nothing; `revoke-api-key` revokes a key or fails; wrong arguments store nothing and are not logged
- `RevokeApiKeyConcurrencyIT`: parallel revocations of one key all report the revocation time that the database keeps
- `ClockConfigIT`: when the machine gives nanoseconds, as Linux does, a repeated revocation still reports the same time as the first
- `ApiKeyCommandsInTerminalIT`: in a JVM of its own under a pseudo-terminal from `script`, `create-api-key` prints only the key, stores its hash, and logs no key
- `SystemConsoleTerminalIT`: with output redirected to a file, `create-api-key` refuses, also when `jdk.console` names another console provider

## Details

- Why tokens are JWTs signed with RSA: [ADR-0003](../../docs/adr/0003-use-jwt-rsa.md)
- Signing: `infrastructure/security/jwt/`
- Events: `infrastructure/messaging/kafka/producer/`
- Schema: Flyway migrations in `src/main/resources/db/migration/`, applied at start-up (SVC-14)
