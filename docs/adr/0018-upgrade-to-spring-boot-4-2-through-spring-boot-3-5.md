# ADR-0018: Upgrade to Spring Boot 4.2 through Spring Boot 3.5

## Status

Proposed

## Context

Every Java service takes its versions from `platform/java/java-bom`: Spring Boot 3.4.2 and Spring Cloud 2024.0.1. Two services, from ADR-0015 and ADR-0017, are still to be written from the template.

Spring Boot gives each minor line at least 13 months of open source support from its release ([support policy](https://spring.io/support-policy)). Release dates on [Maven Central](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/), like every source here, read on 2026-12-18:

| Line | First release | Latest release | 13 months reached |
|---|---|---|---|
| 3.4 | 2024-11-21 | 3.4.13, 2025-12-18 | 2025-12-21 |
| 3.5 | 2025-05-22 | 3.5.16, 2026-06-25 | 2026-06-22 |
| 4.0 | 2025-11-20 | 4.0.11, 2026-12-17 | 2026-12-20 |
| 4.1 | 2026-06-10 | 4.1.4, 2026-12-17 | 2027-07-10 |
| 4.2 | 2026-11-19 | 4.2.1, 2026-12-17 | 2027-12-19 |

Spring Cloud marks 2024.0 and 2025.0 as end of life, and maps 2025.1 to Spring Boot 4.0 and 4.1 ([table](https://spring.io/projects/spring-cloud)). Its 2026.0.1 release builds on Spring Boot 4.2.1 ([`spring-cloud-build` 5.1.1](https://repo1.maven.org/maven2/org/springframework/cloud/spring-cloud-build/5.1.1/spring-cloud-build-5.1.1.pom)).

Integration tests run on PostgreSQL 18.6. In each [`flyway-database-postgresql`](https://repo1.maven.org/maven2/org/flywaydb/flyway-database-postgresql/) jar, `javap -c` on `PostgreSQLDatabase.ensureSupported` shows the newest major version it accepts without a warning:
- 17 in 10.20.1 and 11.7.2, which Spring Boot 3.4.2 and 3.5.16 manage;
- 18 in 11.14.1 and 12.11.0, which Spring Boot 4.0.11 and 4.2.1 manage.

Changes that break this repository, read from the 4.2.1 artifacts on Maven Central unless linked otherwise:
- `spring-cloud-starter-gateway` stops at [4.3.5](https://repo1.maven.org/maven2/org/springframework/cloud/spring-cloud-starter-gateway/maven-metadata.xml); 5.x has only [`spring-cloud-starter-gateway-server-webflux`](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webflux/starter.html). `spring.cloud.gateway.routes` is deprecated since 4.3.0, and the 5.1.1 jar no longer contains that name. Assumption: under it, the gateway starts without routes, and its integration tests fail.
- Flyway's auto-configuration moved into [`spring-boot-flyway`](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-flyway/4.2.1/), which neither `spring-boot-starter-jdbc` nor `spring-boot-starter-data-jpa` brings, so `flyway-core` alone no longer migrates.
- `spring-boot-starter-web` is "deprecated in favor of spring-boot-starter-webmvc" ([descriptor](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-starter-web/4.2.1/spring-boot-starter-web-4.2.1.pom)).
- Jackson 3 is the default, and Jackson 2 "ships in a deprecated form" in [`spring-boot-jackson2`](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-jackson2/4.2.1/) ([4.0 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes)). Three classes inject Jackson 2's `ObjectMapper`. `logstash-logback-encoder` 7.4 uses Jackson 2; [9.0](https://repo1.maven.org/maven2/net/logstash/logback/logstash-logback-encoder/9.0/logstash-logback-encoder-9.0.pom) uses Jackson 3.
- Spring Boot 4.0 renames the tracing properties that ADR-0013's code needs, and marks the old names with the deprecation level `error` ([metadata](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-micrometer-tracing-opentelemetry/4.2.1/)).
- `TestRestTemplate`, in 12 test files, is deprecated for `RestTestClient` ([4.2 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes)).
- Spring Security 7 changes JWT type validation and the JWKS fetch timeout ([servlet](https://docs.spring.io/spring-security/reference/migration/servlet/oauth2.html), [reactive](https://docs.spring.io/spring-security/reference/migration/reactive.html)).
- JUnit Jupiter moves to 6.1.3, while `archunit-junit5` 1.5.1, the latest, builds on [JUnit Platform 1.14.4](https://repo1.maven.org/maven2/com/tngtech/archunit/archunit-junit5-engine-api/1.5.1/archunit-junit5-engine-api-1.5.1.pom).
- Kafka clients move to 4.4.0, and no test sends a record through the Kafka Avro serializer 7.6.0.

The bill of materials also pins `spring-kafka` 3.2.1 and the PostgreSQL driver 42.7.4, older than the 3.3.2 and 42.7.5 that Spring Boot 3.4.2 manages. Spring Boot 4.2 runs on [Java 17 to 27](https://docs.spring.io/spring-boot/system-requirements.html); the services use 21.

## Options

Target:
- **Stay on 3.4.2:** rejected: no public fix since 2025-12-18, and the Flyway warning stays.
- **3.5 or 4.0:** rejected: their 13 months are over or end on 2026-12-20.
- **4.1 with Spring Cloud 2025.1:** rejected: its 13 months end five months before those of 4.2, for the same work except `TestRestTemplate`.
- **4.2 with Spring Cloud 2026.0:** chosen: the longest support, and a Spring Cloud release built on it.

Path:
- **One pull request from 3.4.2 to 4.2.1:** rejected: the 4.0 release notes "strongly recommend that you upgrade to Spring Boot 3.5 before migrating to Spring Boot 4.0". A failure there would also have many suspects.
- **Through 3.5, then 4.2:** chosen.
- **Through 3.5, 4.0 and 4.1:** rejected: two more pull requests across every service, for lines left within weeks.

Starters:
- **Modular starters:** chosen: each service names the modules it uses.
- **Classic starters,** which promise "full auto-configuration support": rejected: a smaller diff, but each service loads every module and still owes the move.

## Decision

- Upgrade in two pull requests, each passing `./mvnw verify` in every service:
  1. Spring Boot 3.5.16 and Spring Cloud 2025.0.3. Drop the `spring-kafka` and driver pins. Move the gateway to `spring-cloud-starter-gateway-server-webflux` and `spring.cloud.gateway.server.webflux.*`. Fix every new deprecation warning.
  2. Spring Boot 4.2.1 and Spring Cloud 2026.0.1. Use modular starters, `spring-boot-starter-flyway` included. Move the three classes to Jackson 3, and `logstash-logback-encoder` to 9.0.
- Before each merge, start every service once with `spring-boot-properties-migrator`, without committing it, and rename what it reports.
- Keep `TestRestTemplate` in the second pull request; a later one moves the 12 files to `RestTestClient`.
- Merge both before the code of `tenant-service`, `waiting-room-service` and ADR-0013.
- ADR-0013 keeps its decision: `spring-boot-starter-opentelemetry` 4.2.1 depends on the two libraries it chose. Its code uses the 4.x names:
  - `management.opentelemetry.tracing.export.otlp.endpoint`, still without default;
  - `management.tracing.export.enabled`, which still decides whether "to export and propagate traces", so ADR-0013's warning applies to it;
  - sampling and Kafka observation keep their names and defaults.
- ADR-0013's code excludes `micrometer-registry-otlp` from the OpenTelemetry starter in Maven, so metrics go only through Prometheus. If tests fail without it, stop and ask the project owner.

## Consequences

Positive:
- Open source support lasts until at least 2027-12-19.
- Flyway supports the PostgreSQL release that tests run on.
- The new services and the code of ADR-0013 are written once, on the target.

Negative:
- Every `pom.xml` changes twice, and branches open at each step must rebase.
- Until the second step merges, the services run on 3.5, which gets no public fix.
- 4.2.0 is a month old.
- The services run the OpenTelemetry starter without a library it declares, `micrometer-registry-otlp`.
- `TestRestTemplate` warns until its pull request.
- The first pull request updates `platform/java/README.md`, which lists both pins. The second updates `docs/standards/java.md`, whose introduction names Spring Boot 3 and whose JAVA-48 names JUnit 5.
- Assumption: `archunit-junit5` 1.5.1 runs on JUnit Platform 6. The architecture tests show it; otherwise they call ArchUnit from plain JUnit tests.
- Assumption: `logstash-logback-encoder` 9.0 works with the Logback 1.6.8 of Spring Boot 4.2.1. The log lines of each service show it.
- Assumption: the Kafka Avro serializer 7.6.0 works with `kafka-clients` 4.4.0. No test proves it until the end-to-end test with Kafka.
