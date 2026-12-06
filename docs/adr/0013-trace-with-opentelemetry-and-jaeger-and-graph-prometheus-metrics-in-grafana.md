# ADR-0013: Trace with OpenTelemetry and Jaeger, and graph Prometheus metrics in Grafana

## Status

Proposed

## Context

CORE-21 asks for logs, traces, health and metrics. Today:
- Only `seat-inventory-service` and `test-service` serve `GET /actuator/metrics` (SVC-11).
- Only the gateway has a tracer, Brave, sampling at the [default](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/) 0.1 and reporting nothing. Spring Boot 3.4.2 [leaves Kafka observation off](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-autoconfigure/3.4.2/).
- `traceId` holds the request ID in logs (SVC-09) and errors (API-21), but Micrometer tracers [log their trace ID there](https://docs.spring.io/spring-boot/3.4/reference/actuator/tracing.html#actuator.micrometer-tracing.logging).

Local work runs without Docker, on a laptop with 2 cores, 4 threads and 8 GB shared with k6, the services and PostgreSQL.

Measured on 2026-12-06 with the scenario and laptop of [ADR-0011](./0011-use-k6-for-load-tests.md), three runs each, holds through the gateway of `40a0bc3` had a median (p50) of 12.83 to 20.40 ms. With the five logger levels from before that commit, three at `DEBUG`, 30 synchronous lines per request raised it to 21.24 to 29.06 ms. p99 moved both ways. Mean idle processor time in `iostat -w 1` was 1 to 8 %: the laptop was saturated.

Prediction, written before any run: a hold through the gateway makes 3 spans, exported in batches off the request thread. Against sampling 0, gateway p50 rises at most 5 % at 0.1 and 15 % at 1.0. Jaeger, Prometheus and Grafana together use under 1 GB of resident memory, though Grafana [recommends 512 MB](https://grafana.com/docs/grafana/latest/setup-grafana/installation/).

To check it, run the scenario through the gateway at sampling 0, 0.1 and 1.0, beside Jaeger and Prometheus. Use the most virtual users that keep mean idle processor time above 25 %, in three rotated rounds. Record p50, p99, holds per second, idle time, and resident memory from `ps`.

## Options

Reporting traces:
- **OpenTelemetry bridge, OpenTelemetry Protocol (OTLP) and Jaeger:** chosen. OTLP is an open protocol, [stable for traces](https://opentelemetry.io/docs/specs/otlp/), and [its exporter](https://repo1.maven.org/maven2/io/opentelemetry/opentelemetry-exporter-otlp/maven-metadata.xml) reached 1.68.0 on 2026-11-06. Jaeger v2 [runs as one binary built for macOS](https://www.jaegertracing.io/download/), [receives OTLP](https://www.jaegertracing.io/docs/2.23/architecture/apis/), [keeps traces in memory and serves its own pages](https://www.jaegertracing.io/docs/2.23/getting-started/), and [can keep traces by outcome](https://www.jaegertracing.io/docs/2.23/architecture/sampling/).
- **Brave to Zipkin:** rejected. [Brave](https://repo1.maven.org/maven2/io/zipkin/brave/brave/maven-metadata.xml) and [Zipkin 3.6.1](https://repo1.maven.org/maven2/io/zipkin/zipkin-server/maven-metadata.xml) last released in March and April 2026, and Zipkin's heap may reach 2 GB here (`java -XX:+PrintFlagsFinal -version`) without `-Xmx` and a smaller `MEM_MAX_SPANS`.
- **OpenTelemetry bridge with its Zipkin exporter:** rejected: the exporter [stops at 1.64.0](https://repo1.maven.org/maven2/io/opentelemetry/opentelemetry-exporter-zipkin/maven-metadata.xml) of 2026-07-10.

Meaning of `traceId`:
- **The World Wide Web Consortium (W3C) trace ID, with the request ID under `requestId`:** chosen: a quoted `traceId` opens its trace, as root cause analysis needs. No client outside this repository exists yet, so this breaking change (API-23) needs no `/api/v2/` (API-24).
- **The request ID, with the tracer's keys renamed:** rejected: a quoted `traceId` reaches its trace only through log lines.

Viewing metrics:
- **Prometheus and Grafana:** chosen. Grafana graphs a k6 run from a [Prometheus data source](https://prometheus.io/docs/visualization/grafana/).
- **Prometheus alone:** rejected. Its [expression browser](https://prometheus.io/docs/visualization/browser/) serves ad hoc queries and debugging, and points to Grafana for graphs.

## Decision

- Services instrument through the Micrometer Observation API only, never a tracer library.
- Replace Brave in the gateway with `micrometer-tracing-bridge-otel` and [`opentelemetry-exporter-otlp`](https://docs.spring.io/spring-boot/3.4/reference/actuator/tracing.html#actuator.micrometer-tracing.tracer-implementations.otel-otlp), versioned by the [Spring Boot bill of materials](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/3.4.2/). Locally, export to `http://localhost:4318/v1/traces`; the endpoint has [no default](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/). Propagate W3C trace context over HTTP, and turn on Kafka observation.
- `traceId` holds the W3C trace ID everywhere, `ErrorResponse` included; `requestId` holds the request ID of SVC-08, and `spanId` the span ID. Drop `correlationId`: it repeats the request ID, and the trace ID ties a flow's requests and events together.
  - Assumption: a request that is not sampled still logs and passes on its trace ID; an integration test checks it.
- Never set `management.tracing.enabled=false`: in Spring Boot 3.4.2 it also [turns off propagation](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/), so each service would log its own trace ID. Measure "tracing off" as sampling 0. Without trace context, as when rejected before the tracer starts, a request gets a random W3C trace ID, keeping one form.
- Ship this in one breaking pull request for every service (SVC-07) after the student ticket endpoints, with `!` and a `BREAKING CHANGE:` footer (API-23). It changes API-21, SVC-06, SVC-09, CODE-31 and `error.openapi.yaml`.
- Assumption: sampling 1.0 in `local` and 0.1 elsewhere, read from the environment, until measured.
- Add `micrometer-registry-prometheus`, and serve health, metrics and `GET /actuator/prometheus` on a private management port, the application port plus 1,000. Point health checks there, and change SVC-11, SVC-12 and JAVA-30 to allow that port, with `prometheus` only on it. A service that has not moved keeps its endpoints on its application port.
- Move `gateway-service` (9080), `auth-service` (9082), `seat-inventory-service` (9084) and `test-service` (7868) together after the student ticket endpoints, and `user-service` (9083) at its next change.
- Prometheus scrapes each management port every 15 s. The platform operator of [product](../core/product.md) reads metrics in Grafana, and looks up a quoted `traceId` in Jaeger and, with `jq`, in the logs.
- Locally, the project owner downloads and runs:
  - Jaeger, its memory store [capped](https://www.jaegertracing.io/docs/2.23/storage/memory/) at `max_traces: 20000`, nine runs of 2,200 holds.
  - Prometheus, [one binary](https://prometheus.io/docs/introduction/first_steps/) on port 9090.
  - Grafana, from its [binary or Homebrew](https://grafana.com/docs/grafana/latest/setup-grafana/installation/mac/), with `GF_SERVER_HTTP_PORT=3100`, since the demo school serves 3001 and 3000, [Grafana's default](https://grafana.com/docs/grafana/latest/setup-grafana/configure-grafana/).

## Consequences

Positive:
- A hold can be followed through every service and event from a quoted `traceId`.
- Metrics keep a history.

Negative:
- Three more processes, installed by the project owner from outside Maven Central, share the laptop and enter later measurements.
- Sampling at 0.1 drops 90 % of traces, rare failures included. Keeping them by outcome needs every span exported, which [costs the services and Jaeger](https://www.jaegertracing.io/docs/2.23/architecture/sampling/); a later measurement decides.
- Jaeger's memory store is [not for production](https://www.jaegertracing.io/docs/2.23/storage/memory/) and empties on restart; deployment needs another store.
- `SlotGateApiError.traceId` of the software development kit changes meaning.
- Each service gains a second port, changing its `README.md`, `.env.example` and health checks.
- The security filter chain of `auth-service` [also guards](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-actuator-autoconfigure/3.4.2/) its management port and must permit those endpoints.
- Database calls get no span: the [Spring Boot bill of materials](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-dependencies/3.4.2/) has no tracing library for them.
