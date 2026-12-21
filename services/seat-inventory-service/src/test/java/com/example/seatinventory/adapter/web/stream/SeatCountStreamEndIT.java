package com.example.seatinventory.adapter.web.stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.test.context.TestPropertySource;

import com.example.seatinventory.SeatInventoryServiceApplication;
import com.example.seatinventory.support.PostgresIntegrationTest;
import com.example.seatinventory.support.SeatCountReading;
import com.example.seatinventory.support.SeatCountReading.End;

@TestPropertySource(properties = "seat-stream.max-duration=PT1S")
@RequiredArgsConstructor
class SeatCountStreamEndIT extends PostgresIntegrationTest {

    // The web server waits 30 seconds for an open request before it stops.
    private static final Duration SHORTER_THAN_THE_WAIT_OF_THE_WEB_SERVER = Duration.ofSeconds(15);

    private final TestRestTemplate rest;
    private final Environment environment;

    @Test
    void completesAStreamAfterItsMaximumDuration() {
        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            await().untilAsserted(() -> assertThat(page.end()).isEqualTo(End.COMPLETE));

            assertThat(page.events()).isNotEmpty();
        }
    }

    @Test
    void completesOpenStreamsWhenTheServiceStops() {
        ConfigurableApplicationContext service = startAnotherService();
        String serviceUrl = "http://localhost:" + service.getEnvironment().getProperty("local.server.port");

        try (SeatCountReading page = SeatCountReading.start(serviceUrl)) {
            CompletableFuture<Void> stopped = CompletableFuture.runAsync(service::close);

            assertThat(stopped).succeedsWithin(SHORTER_THAN_THE_WAIT_OF_THE_WEB_SERVER);
            await().untilAsserted(() -> assertThat(page.end()).isEqualTo(End.COMPLETE));
        }
    }

    // Spring's test support needs its own service to stay up, so the test stops another one.
    private ConfigurableApplicationContext startAnotherService() {
        return new SpringApplicationBuilder(SeatInventoryServiceApplication.class)
            .profiles("test")
            .run(
                "--server.port=0",
                "--spring.datasource.url=" + environment.getProperty("spring.datasource.url"),
                "--spring.datasource.username=" + environment.getProperty("spring.datasource.username"),
                "--spring.datasource.password=" + environment.getProperty("spring.datasource.password"));
    }
}
