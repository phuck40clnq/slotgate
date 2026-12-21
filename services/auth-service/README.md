# auth-service

The service that issues the signed tokens the gateway verifies: student tickets for the API key of a school and, only in the `local` profile, tokens for password sign-ins. For anyone who changes who gets a token.

## Why it exists

Credentials stay in one service, so no other service ever sees a password. It owns credentials only; profiles belong to `user-service`, and permissions to each service.

## API and events

- The endpoints and the tokens are described in [authentication](../../docs/architecture/authentication.md).
- The [auth contract](../../contracts/openapi/auth/auth.openapi.yaml) describes the student tickets and the key set. Registration and sign-in have no contract, and `POST /api/v1/auth/student-ticket-renewals` is not built.
- Every request except `GET /oauth2/jwks` and `GET /actuator/health` needs the `X-Internal-Gateway-Secret` that the gateway adds, and gets `403` without it ([ADR-0021](../../docs/adr/0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)).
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
| `GATEWAY_SECRET` | Proves that a request came through the gateway; at least 32 characters, required outside `local`, whose default is public |
| `DB_URL` | JDBC URL of the database; `local` builds it from `DB_NAME` instead |
| `DB_NAME`, `DB_USER`, `DB_PASS` | Database `slotgate_auth`; only `local` has defaults, which match `infrastructure/postgres/` |
| `DB_POOL_SIZE` | Connection pool size; defaults to `10` |
| `OAUTH_JWK_SET_URI` | Written into the `iss` claim of every token; required, without default |
| `JWT_PRIVATE_KEY_LOCATION`, `JWT_PUBLIC_KEY_LOCATION` | Spring resource locations of the signing keys, such as `file:/run/secrets/private.pem`; default to `classpath:keys/` |
| `SCHEMA_REGISTRY_URL` | Schema Registry; defaults to `http://localhost:8081` |

## Run

Generate the key pair once, as step 3 of the root [`README.md`](../../README.md#getting-started) shows, then:

```bash
cd services/auth-service
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run
```

Only registering and signing in need Kafka and Schema Registry, from [`infrastructure/kafka/`](../../infrastructure/kafka/README.md), because they publish events.

### API keys

The commands of [ADR-0012](../../docs/adr/0012-issue-student-tickets-to-school-servers-that-present-an-api-key.md) create and revoke the API key of a school's server. They start no web server:

```bash
cd services/auth-service
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="create-api-key --tenant 4b8e2f1c-6a3d-4c7e-9f0b-1d2a3c4e5f60 --environment sandbox"
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="revoke-api-key <id>"
```

- `--tenant` takes the ID of the school's tenant, which every ticket of the key names. No service checks that the tenant exists yet.
- `--environment` takes `sandbox` or `live`.
- `create-api-key` prints the key once, alone on its line, and only to an interactive terminal, as [JAVA-44](../../docs/standards/java.md#logging) requires. Without a terminal it creates no key and exits with `1`.
- The exit code is `0` when done, `1` when refused or failed, and `2` for wrong arguments.

## Test

```bash
cd services/auth-service
./mvnw verify
```

This needs no Docker: the integration tests start their own PostgreSQL ([ADR-0004](../../docs/adr/0004-run-integration-tests-on-embedded-postgresql.md)) and signing keys.

- `MigrationIT`: the service applies every migration at start-up
- `ApiKeyTenantMigrationIT`: a key made before keys had a tenant is revoked, and an earlier revocation keeps its time
- `AuthUserPersistenceAdapterIT`: a second user with the same email is rejected
- `ApiKeyPersistenceAdapterIT`: an API key is found by its hash, and a second key with the same hash is rejected
- `ApiKeysTableIT`: the database rejects an inconsistent API key row, such as an active key without a tenant
- `DatabaseCredentialsIT`: outside `local`, the database and its credentials come from the environment only
- `DatabaseUnavailableIT`: a ticket request gets `503` while the database is down
- `GatewaySecretFilterIT`: a request without the secret of the gateway gets `403`, and a wrong secret is not logged
- `StudentTicketControllerIT`: an active API key gets a ticket that the key set verifies; any other key gets `401`, a wrong student ID `400`, and no key reaches the log
- `AuthControllerIT`: in `local`, an incomplete registration or sign-in gets `400`; neither its body nor an email already registered is logged
- `RegisterUserServiceIT`: when two requests register one email, the log names the broken constraint, not the email
- `SecurityConfigIT`: outside `local`, only ticket requests, `GET /oauth2/jwks` and `GET /actuator/health` pass; every other path, `register` and `login` included, gets `404`
- `ApiKeyCommandsIT`: `revoke-api-key` revokes a key or fails, and wrong arguments store nothing and are not logged
- `ApiKeyCommandsInTerminalIT`, `SystemConsoleTerminalIT`: `create-api-key` prints only the key, logs no key, and refuses without a terminal
- `RevokeApiKeyConcurrencyIT`, `ClockConfigIT`: every revocation of one key reports the time that the database keeps

## Details

- Why tokens are JWTs signed with RSA: [ADR-0003](../../docs/adr/0003-use-jwt-rsa.md)
- Signing: `infrastructure/security/jwt/`
- Events: `infrastructure/messaging/kafka/producer/`
- Schema: Flyway migrations in `src/main/resources/db/migration/`, applied at start-up (SVC-14)
