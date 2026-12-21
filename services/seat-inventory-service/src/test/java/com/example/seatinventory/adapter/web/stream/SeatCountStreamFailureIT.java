package com.example.seatinventory.adapter.web.stream;

import static com.example.seatinventory.support.SectionFixtures.STUDENT_ID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.example.seatinventory.adapter.web.dto.SeatCountsEvent.SeatCount;
import com.example.seatinventory.application.dto.ReserveSeatCommand;
import com.example.seatinventory.application.port.in.OpenSectionUseCase;
import com.example.seatinventory.application.port.in.ReserveSeatUseCase;
import com.example.seatinventory.support.SeatCountReading;
import com.example.seatinventory.support.SectionFixtures;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

/**
 * Fills and breaks a PostgreSQL server of its own, so the other tests keep theirs.
 */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "seat-stream.keep-alive-interval=PT0.2S")
@ActiveProfiles("test")
@DirtiesContext
@RequiredArgsConstructor
class SeatCountStreamFailureIT {

    private static final EmbeddedPostgres POSTGRES = startPostgres();
    private static final String SEND_BUFFER_BYTES = "65536";

    private final OpenSectionUseCase openSection;
    private final ReserveSeatUseCase reserveSeat;
    private final TestRestTemplate rest;
    private final JdbcClient jdbcClient;
    private final SeatCountBoard board;

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
    }

    @Test
    void keepsStreamsOpenWhileTheDatabaseCannotBeRead() {
        UUID sectionId = openSection(3);

        try (SeatCountReading openPage = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> openPage.shows(sectionId, 3));
            jdbcClient.sql("ALTER TABLE section RENAME TO unreadable_section").update();
            await().until(() -> board.awaitNewerThan(SeatCounts.NEVER_READ, Duration.ZERO) == SeatCounts.NEVER_READ);

            try (SeatCountReading newPage = SeatCountReading.start(rest.getRootUri())) {
                await().until(() -> newPage.comments().size() > 5);
                assertThat(newPage.events()).isEmpty();

                jdbcClient.sql("ALTER TABLE unreadable_section RENAME TO section").update();
                holdSeat(sectionId);

                await().until(() -> newPage.shows(sectionId, 2));
                await().until(() -> openPage.shows(sectionId, 2));
            }
        }
    }

    @Test
    void sendsEveryChangeAtOnceToAPageThatReadsAndLaterInOneEventToAPageThatDidNot() {
        openSectionsLargerThanTheNetworkBuffers();
        UUID sectionId = openSection(3);
        UUID otherSectionId = openSection(3);

        try (SeatCountReading silentPage = SeatCountReading.startWithoutReading(rest.getRootUri());
             SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> page.shows(sectionId, 3) && page.shows(otherSectionId, 3));
            holdSeat(sectionId);
            await().until(() -> page.shows(sectionId, 2));
            holdSeat(otherSectionId);
            await().until(() -> page.shows(otherSectionId, 2));
            silentPage.read();

            await().until(() -> silentPage.shows(sectionId, 2) && silentPage.shows(otherSectionId, 2));
            assertThat(silentPage.events().getLast().sections())
                .containsExactlyInAnyOrder(new SeatCount(sectionId, 2), new SeatCount(otherSectionId, 2));
        }
    }

    private UUID openSection(int capacity) {
        return openSection.openSection(SectionFixtures.openSectionCommand(capacity)).sectionId();
    }

    private void holdSeat(UUID sectionId) {
        reserveSeat.reserveSeat(new ReserveSeatCommand(sectionId, STUDENT_ID));
    }

    // About 1.5 MB in the first event of a stream.
    private void openSectionsLargerThanTheNetworkBuffers() {
        jdbcClient.sql("""
                INSERT INTO section (id, code, title, capacity, reserved_seats)
                SELECT gen_random_uuid(), 'BULK' || number, 'Bulk section', 40, 0
                FROM generate_series(1, 20000) AS number
                """)
            .update();
    }

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.builder().start();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    // Linux lets the send buffer of a connection grow to several MB, unless its size is set. The first event would then
    // fit in it, and no write would ever wait for a page that does not read.
    @TestConfiguration
    static class FixedSendBuffer {

        @Bean
        WebServerFactoryCustomizer<TomcatServletWebServerFactory> fixedSendBuffer() {
            return server -> server.addConnectorCustomizers(
                connector -> connector.setProperty("socket.txBufSize", SEND_BUFFER_BYTES));
        }
    }
}
