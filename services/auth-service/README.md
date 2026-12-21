# auth-service

The service that registers users and checks their passwords, in the `local` profile only, and issues the signed tokens the gateway verifies. For anyone who changes how users sign up or sign in.

## Why it exists

Credentials stay in one service, so no other service ever sees a password. It owns credentials only; profiles belong to `user-service`, and permissions to each service.

## API and events

- The endpoints and the token are described in [authentication](../../docs/architecture/authentication.md). They have no OpenAPI contract in `contracts/openapi/`.
- The [auth contract](../../contracts/openapi/auth/auth.openapi.yaml) describes only the student ticket endpoints of ADR-0012, which are not built yet.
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
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="create-api-key --environment sandbox"
SPRING_PROFILES_ACTIVE=local OAUTH_JWK_SET_URI=http://localhost:8082/oauth2/jwks ./mvnw spring-boot:run -Dspring-boot.run.arguments="revoke-api-key <id>"
```

- `--environment` takes `sandbox` or `live`.
- `create-api-key` prints the key once, alone on its line, and only to an interactive terminal, as [JAVA-44](../../docs/standards/java.md#logging) requires; the service keeps only its hash.
- The log line `API key created` gives the key's ID, environment and first characters, never the key.
- Without a terminal, as with redirected output or a job on a hosting platform, `create-api-key` creates no key and exits with `1`.
- The exit code is `0` when done, `1` when refused or failed, as with `API_KEY_NOT_FOUND`, and `2` for wrong arguments. Maven shows a code other than `0` in `Process terminated with exit code`.

## Test

```bash
cd services/auth-service
./mvnw verify
```

This needs no Docker and no running database: the integration tests start their own PostgreSQL ([ADR-0004](../../docs/adr/0004-run-integration-tests-on-embedded-postgresql.md)) and their own signing keys.

- `MigrationIT`: the service applies every migration at start-up
- `AuthUserPersistenceAdapterIT`: a user is found by email, and a second user with the same email is rejected
- `ApiKeyPersistenceAdapterIT`: an API key is found by its hash, also once revoked with its revocation time, and a second key with the same hash is rejected
- `ApiKeysTableIT`: the database rejects an API key row with an unknown environment, a malformed hash, a prefix that does not match its environment, or a revocation before its creation
- `DatabaseCredentialsIT`: `dev` and `prod` take the database and its credentials from the environment only
- `AuthControllerIT`: over HTTP, in `local`, an incomplete registration or sign-in gets `400` `INVALID_REQUEST` with its request ID; neither its body nor an email already registered is logged
- `RegisterUserServiceIT`: when two requests register one email, the log names the broken constraint, not the email
- `SecurityConfigIT`: over HTTP, outside `local`, `GET /oauth2/jwks` and `GET /actuator/health` pass the security chain, every other path and method, `register` and `login` included, gets `404` `RESOURCE_NOT_FOUND` with its request ID, and no default user exists
- `ApiKeyCommandsIT`: in the test JVM, whose output is no terminal, `create-api-key` refuses and stores nothing; `revoke-api-key` revokes a key or fails with `API_KEY_NOT_FOUND`; wrong arguments store nothing and are not logged
- `RevokeApiKeyConcurrencyIT`: 2 and 50 parallel revocations of one key all report the one revocation time that the database keeps
- `ClockConfigIT`: when the machine gives nanoseconds, as Linux does, a repeated revocation still reports the same time as the first
- `ApiKeyCommandsInTerminalIT`: in a JVM of its own under a pseudo-terminal from `script`, `create-api-key` prints only the key, stores its hash, and logs no key to the console or the log file
- `SystemConsoleTerminalIT`: run in a JVM of its own with output redirected to a file, `create-api-key` refuses and stores no key, also when `jdk.console` names another console provider

## Details

- Why tokens are JWTs signed with RSA: [ADR-0003](../../docs/adr/0003-use-jwt-rsa.md)
- Signing: `infrastructure/security/jwt/`
- Events: `infrastructure/messaging/kafka/producer/`
- Schema: Flyway migrations in `src/main/resources/db/migration/`, applied at start-up; Hibernate only validates the entities against them, in every profile (SVC-14)
