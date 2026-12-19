package com.example.seatinventory.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.InstantSource;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import com.example.seatinventory.application.dto.ReserveSeatCommand;
import com.example.seatinventory.application.dto.SeatHoldResult;
import com.example.seatinventory.application.port.in.OpenSectionUseCase;
import com.example.seatinventory.application.port.in.ReserveSeatUseCase;
import com.example.seatinventory.support.PostgresIntegrationTest;
import com.example.seatinventory.support.SectionFixtures;

// Gives the service a time in nanoseconds, as Linux does; macOS gives microseconds, which hide a lost digit.
@RequiredArgsConstructor
class ClockConfigIT extends PostgresIntegrationTest {

    private final OpenSectionUseCase openSection;

    private final ReserveSeatUseCase reserveSeat;

    @Test
    void givesOneHoldTheSameTimesBeforeAndAfterItIsStored() {
        UUID sectionId = openSection.openSection(SectionFixtures.openSectionCommand(1)).sectionId();
        ReserveSeatCommand command = new ReserveSeatCommand(sectionId, SectionFixtures.STUDENT_ID);
        SeatHoldResult firstAnswer = reserveSeat.reserveSeat(command);

        SeatHoldResult laterAnswer = reserveSeat.reserveSeat(command);

        assertThat(laterAnswer)
            .returns(firstAnswer.heldAt(), SeatHoldResult::heldAt)
            .returns(firstAnswer.expiresAt(), SeatHoldResult::expiresAt);
    }

    @TestConfiguration
    static class NanosecondTime {

        @Bean
        @Primary
        InstantSource nanosecondTime() {
            return () -> Instant.parse("2026-12-19T08:00:00.123456789Z");
        }
    }
}
