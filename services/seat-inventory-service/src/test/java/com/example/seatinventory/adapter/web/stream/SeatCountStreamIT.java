package com.example.seatinventory.adapter.web.stream;

import static com.example.seatinventory.support.SectionFixtures.STUDENT_ID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.client.TestRestTemplate;

import com.example.seatinventory.adapter.web.dto.SeatCountsEvent.SeatCount;
import com.example.seatinventory.application.dto.ReserveSeatCommand;
import com.example.seatinventory.application.port.in.OpenSectionUseCase;
import com.example.seatinventory.application.port.in.ReserveSeatUseCase;
import com.example.seatinventory.support.PostgresIntegrationTest;
import com.example.seatinventory.support.SeatCountReading;
import com.example.seatinventory.support.SectionFixtures;
import com.zaxxer.hikari.HikariDataSource;

@RequiredArgsConstructor
class SeatCountStreamIT extends PostgresIntegrationTest {

    private final OpenSectionUseCase openSection;
    private final ReserveSeatUseCase reserveSeat;
    private final TestRestTemplate rest;
    private final HikariDataSource dataSource;

    @Test
    void startsWithEverySection() {
        UUID sectionId = openSection(3);
        UUID otherSectionId = openSection(7);

        try (SeatCountReading earlierPage = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> earlierPage.shows(sectionId, 3) && earlierPage.shows(otherSectionId, 7));

            try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
                await().until(() -> !page.events().isEmpty());

                assertThat(page.events().getFirst().sections())
                    .contains(new SeatCount(sectionId, 3), new SeatCount(otherSectionId, 7));
            }
        }
    }

    @Test
    void sendsOneChangeToEveryOpenStream() {
        UUID sectionId = openSection(3);

        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri());
             SeatCountReading otherPage = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> page.shows(sectionId, 3) && otherPage.shows(sectionId, 3));
            reserveSeat.reserveSeat(new ReserveSeatCommand(sectionId, STUDENT_ID));

            await().until(() -> page.shows(sectionId, 2));
            await().until(() -> otherPage.shows(sectionId, 2));
        }
    }

    @Test
    void sendsOnlyTheSectionThatChangedAfterTheFirstEvent() {
        UUID sectionId = openSection(3);

        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> page.shows(sectionId, 3));
            reserveSeat.reserveSeat(new ReserveSeatCommand(sectionId, STUDENT_ID));

            await().until(() -> page.shows(sectionId, 2));
            assertThat(page.events().getLast().sections()).containsExactly(new SeatCount(sectionId, 2));
        }
    }

    @Test
    void sendsASectionThatOpensLater() {
        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> !page.events().isEmpty());
            UUID sectionId = openSection(9);

            await().until(() -> page.shows(sectionId, 9));
        }
    }

    @Test
    void keepsNoDatabaseConnectionWhileStreamsAreOpen() {
        try (SeatCountReading page = SeatCountReading.start(rest.getRootUri());
             SeatCountReading otherPage = SeatCountReading.start(rest.getRootUri())) {
            await().until(() -> !page.events().isEmpty() && !otherPage.events().isEmpty());

            await().until(() -> dataSource.getHikariPoolMXBean().getActiveConnections() == 0);
            assertThat(page.end()).isEqualTo(SeatCountReading.End.NOT_YET);
        }
    }

    private UUID openSection(int capacity) {
        return openSection.openSection(SectionFixtures.openSectionCommand(capacity)).sectionId();
    }
}
