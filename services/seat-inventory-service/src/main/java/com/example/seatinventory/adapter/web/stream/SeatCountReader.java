package com.example.seatinventory.adapter.web.stream;

import java.util.stream.Collectors;

import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.example.seatinventory.application.dto.SectionResult;
import com.example.seatinventory.application.port.in.ListSectionsUseCase;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Reads the seats left once per interval for all streams together, and not at all while no stream is open.
 */
@Component
@RequiredArgsConstructor
@Slf4j
class SeatCountReader {

    private final ListSectionsUseCase listSections;
    private final SeatCountStreams streams;
    private final SeatCountBoard board;

    @Scheduled(fixedDelayString = "${seat-stream.read-interval}")
    void readSeatCounts() {
        if (!streams.isAnyOpen()) {
            board.withdraw();
            return;
        }
        try {
            board.publish(listSections.listSections().stream()
                .collect(Collectors.toMap(SectionResult::sectionId, SectionResult::seatsLeft)));
        } catch (DataAccessException exception) {
            // Open streams stay open and catch up with the first read that succeeds.
            board.withdraw();
            log.error("Open seat count streams wait: the seats left could not be read", exception);
        }
    }
}
