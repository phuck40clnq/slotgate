package com.example.seatinventory.adapter.web.stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.RequestEntity;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

import com.example.seatinventory.common.error.ErrorResponse;
import com.example.seatinventory.support.PostgresIntegrationTest;
import com.example.seatinventory.support.SeatCountReading;

// One stream may open, and a silent stream shows a sign of life five times a second.
@TestPropertySource(properties = {"seat-stream.limit=1", "seat-stream.keep-alive-interval=PT0.2S"})
@RequiredArgsConstructor
class SeatStreamLimitIT extends PostgresIntegrationTest {

    private final TestRestTemplate rest;
    private final SeatCountStreams streams;

    @Test
    void refusesAStreamAboveTheLimitInTheErrorFormat() {
        await().until(() -> !streams.isAnyOpen());

        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            ResponseEntity<ErrorResponse> refused = askForOneMoreStream();

            assertThat(refused.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
            assertThat(refused.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);
            assertThat(refused.getBody().code()).isEqualTo("SEAT_STREAM_LIMIT_REACHED");
            assertThat(page.end()).isEqualTo(SeatCountReading.End.NOT_YET);
        }
    }

    @Test
    void givesThePlaceOfAPageThatLeftToAnotherPage() {
        await().until(() -> !streams.isAnyOpen());
        SeatCountReading page = SeatCountReading.start(rest.getRootUri());
        await().until(() -> !page.events().isEmpty());

        page.close();

        await().untilAsserted(() -> assertThat(streams.isAnyOpen()).isFalse());
    }

    @Test
    void sendsASignOfLifeWhileNothingChanges() {
        await().until(() -> !streams.isAnyOpen());

        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            await().untilAsserted(() -> assertThat(page.comments()).hasSizeGreaterThan(2));
        }
    }

    private ResponseEntity<ErrorResponse> askForOneMoreStream() {
        return rest.exchange(
            RequestEntity.get(rest.getRootUri() + "/api/v1/seat-inventory/seat-counts")
                .accept(MediaType.TEXT_EVENT_STREAM)
                .build(),
            ErrorResponse.class);
    }
}
