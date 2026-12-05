# ADR-0013: Trace with Brave and Zipkin, and scrape metrics with Prometheus

## Status

Proposed

## Context

CORE-21 asks every service to log JSON to standard output, propagate trace context over HTTP and events, and expose health and metrics. Today:
- Only `seat-inventory-service` and `test-service` serve `GET /actuator/metrics` (SVC-11).
- Only the gateway has a tracer, Brave, which samples at the [default](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/) probability of 0.1 and reports nothing.
- No other service continues a trace, and Spring Boot 3.4.2 [leaves Kafka observation off](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-autoconfigure/3.4.2/).

Constraints:
- Local work runs without Docker, on a laptop with 2 cores, 4 threads and 8 GB that also runs k6, the services and PostgreSQL.
- [Brave](https://repo1.maven.org/maven2/io/zipkin/brave/brave/6.0.3/) and the [OpenTelemetry bridge](https://repo1.maven.org/maven2/io/micrometer/micrometer-tracing-bridge-otel/1.4.2/) both log the trace ID as `traceId`, the key of the request ID (SVC-09) that errors return (API-21).

Measured on 2026-12-06 with the scenario and laptop of [ADR-0011](./0011-use-k6-for-load-tests.md): the gateway ran with its logger levels of `main`, three at `DEBUG`, and with `INFO` only. Gateway median (p50) was 26.51, 29.06 and 21.24 ms at `DEBUG`, and 20.40, 12.83 and 15.73 ms at `INFO`. `DEBUG` wrote 30 lines per request synchronously, `INFO` none. p99 moved both ways, so it shows nothing. Mean idle processor time in `iostat -w 1` was 1 to 8 % in every gateway run: the laptop was saturated, and added work showed in p50.

Prediction, written before any run: a hold through the gateway makes 3 spans, which a background thread reports in batches. Against tracing off, gateway p50 rises by at most 5 % at sampling 0.1 and 15 % at 1.0. Zipkin, Prometheus and Grafana together use under 1 GB of resident memory.

To check it, run the scenario through the gateway with tracing off (`management.tracing.enabled=false`), at 0.1 and at 1.0, with Zipkin and Prometheus running. Use the most virtual users that keep mean idle processor time above 25 %, and three rounds in rotated order. Record p50, p99, holds per second, idle processor time, and resident memory from `ps`.

## Options

Reporting traces:
- **Brave to Zipkin:** chosen. `zipkin-server-3.6.1-exec.jar` from [Maven Central](https://repo1.maven.org/maven2/io/zipkin/zipkin-server/3.6.1/) runs with `java -jar`. `micrometer-tracing-bridge-brave` and `zipkin-reporter-brave` take their versions from the [Spring Boot bill of materials (BOM)](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/3.4.2/) that the platform BOM imports.
- **OpenTelemetry bridge with OpenTelemetry Protocol (OTLP):** an open standard, also in that BOM. Rejected for now. Assumption: no OTLP receiver, such as the OpenTelemetry Collector, Jaeger or Grafana Tempo, is a jar on Maven Central or a checked Homebrew package.
- **OpenTelemetry bridge with its Zipkin exporter:** rejected. `opentelemetry-exporter-zipkin` [stops at 1.64.0](https://repo1.maven.org/maven2/io/opentelemetry/opentelemetry-exporter-zipkin/maven-metadata.xml) of 2026-07-10, while the OTLP exporter [reached 1.68.0](https://repo1.maven.org/maven2/io/opentelemetry/opentelemetry-exporter-otlp/maven-metadata.xml) on 2026-11-06. Why it stopped is not checked.

Meaning of `traceId`:
- **Keep `traceId` as the request ID, and log the tracer's IDs as `w3cTraceId` and `spanId`:** chosen, because no contract changes and no key changes its meaning. Assumption: a `CorrelationScopeCustomizer` bean renames the field of Brave; an integration test checks the keys.
- **Make `traceId` the World Wide Web Consortium (W3C) trace ID everywhere, and move the request ID to `requestId`:** not chosen here. It is the target, since a quoted `traceId` would open its trace. It changes the meaning of `ErrorResponse.traceId`, a breaking change (API-23), so the project owner decides. It costs least now, before any client outside this repository: after the first school connects, API-24 requires `/api/v2/`.
- **Make the request ID from the trace ID at the gateway:** rejected, because a client that sends `X-Request-Id` (SVC-08) still gets two IDs.

## Decision

- Instrument through the Micrometer Observation API only; no service code names Brave or Zipkin.
- Add `micrometer-tracing-bridge-brave` and `zipkin-reporter-brave`, propagate W3C trace context over HTTP, and turn on Kafka observation.
- Keep `traceId` as the request ID. Add `mdc.w3cTraceId` and `mdc.spanId` to SVC-06 and to every service in one pull request (SVC-07).
- Read the sampling probability from the environment. Assumption: 1.0 in `local` and 0.1 elsewhere, until measured.
- Add `micrometer-registry-prometheus`. Serve health, metrics and `GET /actuator/prometheus` on a management port, the application port plus 1,000, never published outside the host or cluster, and point health checks there.
- Change SVC-11 to allow a management port, and SVC-12 and JAVA-30 to allow `prometheus` only there. A service that has not moved keeps its endpoints on its application port.
- Move `gateway-service` (9080) and `auth-service` (9082) after the student ticket endpoints. `seat-inventory-service` (9084) and `test-service` (7868) widen that scope, so the project owner decides them on acceptance. `user-service` keeps 8083 until its next change, which moves it to 9083.
- Let Prometheus scrape each management port every 15 s. The platform operator of [product](../core/product.md) reads metrics in Grafana, finds a request's log lines with `jq` by `traceId`, and opens its trace in Zipkin by `w3cTraceId`.
- Locally, run `java -jar zipkin-server-3.6.1-exec.jar` on port 9411. The project owner installs Prometheus (9090) and Grafana with Homebrew, Grafana on a port other than 3000 and 3001, which the demo school uses. Assumption: both are Homebrew formulas.

## Consequences

Positive:
- A hold can be followed from the gateway into each service and its events.
- Metrics keep a history to graph beside a k6 run.

Negative:
- Three more processes share the laptop, so later measurements include them.
- Sampling at 0.1 drops 90 % of traces, also those of rare failures. Assumption: sampling by outcome needs an OpenTelemetry Collector, which has no checked local install.
- Zipkin keeps [at most 500,000 spans](https://repo1.maven.org/maven2/io/zipkin/zipkin-server/3.6.1/) in memory (`MEM_MAX_SPANS`), and a restart loses them.
- The latest [Brave](https://repo1.maven.org/maven2/io/zipkin/brave/brave/maven-metadata.xml) and [Zipkin](https://repo1.maven.org/maven2/io/zipkin/zipkin-server/maven-metadata.xml) releases date from March and April 2026. Assumption: moving to OTLP changes dependencies and configuration, not code; a test checks it then.
- A quoted `traceId` reaches its trace only through its log lines.
- Each service gains a second port, and its `README.md`, `.env.example` and health checks change.
- The security filter chain of `auth-service` [also guards](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/) its management port, so it must permit those endpoints.
- Java Database Connectivity (JDBC) calls get no span, since no JDBC tracing library is in the [Spring Boot BOM](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/3.4.2/).
