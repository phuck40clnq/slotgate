package com.example.seatinventory.adapter.web.stream;

import static com.example.seatinventory.support.SectionFixtures.SECTION_ID;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.example.seatinventory.adapter.web.dto.SeatCountsEvent.SeatCount;

class SeatCountBoardTest {

    private static final UUID OTHER_SECTION_ID = UUID.fromString("00000000-0000-0000-0000-00000000000f");
    private static final Duration NO_WAIT = Duration.ZERO;

    private final SeatCountBoard board = new SeatCountBoard();

    @Test
    void givesAStreamThatFellBehindEveryChangeItMissed() throws InterruptedException {
        board.publish(Map.of(SECTION_ID, 5, OTHER_SECTION_ID, 5));
        SeatCounts sent = board.awaitNewerThan(SeatCounts.NEVER_READ, NO_WAIT);
        board.publish(Map.of(SECTION_ID, 4, OTHER_SECTION_ID, 5));
        board.publish(Map.of(SECTION_ID, 4, OTHER_SECTION_ID, 3));

        SeatCounts newest = board.awaitNewerThan(sent, NO_WAIT);

        assertThat(newest.changesSince(sent).sections())
            .containsExactlyInAnyOrder(new SeatCount(SECTION_ID, 4), new SeatCount(OTHER_SECTION_ID, 3));
    }

    @Test
    void givesNothingNewWhenTheNumbersAreTheSame() throws InterruptedException {
        board.publish(Map.of(SECTION_ID, 5));
        SeatCounts sent = board.awaitNewerThan(SeatCounts.NEVER_READ, NO_WAIT);
        board.publish(Map.of(SECTION_ID, 5));

        SeatCounts newest = board.awaitNewerThan(sent, NO_WAIT);

        assertThat(newest).isSameAs(sent);
    }

    @Test
    void hidesOldNumbersFromANewStreamUntilTheNextRead() throws InterruptedException {
        board.publish(Map.of(SECTION_ID, 5));
        board.withdraw();

        SeatCounts beforeTheNextRead = board.awaitNewerThan(SeatCounts.NEVER_READ, NO_WAIT);

        assertThat(beforeTheNextRead).isSameAs(SeatCounts.NEVER_READ);
    }

    @Test
    void givesANewStreamTheNumbersOfTheReadAfterAPause() throws InterruptedException {
        board.publish(Map.of(SECTION_ID, 5));
        board.withdraw();
        board.publish(Map.of(SECTION_ID, 5));

        SeatCounts afterTheNextRead = board.awaitNewerThan(SeatCounts.NEVER_READ, NO_WAIT);

        assertThat(afterTheNextRead.seatsLeftBySection()).containsExactly(Map.entry(SECTION_ID, 5));
    }

    @Test
    void givesANewStreamAnEmptyFirstReadWhenNoSectionIsOpen() throws InterruptedException {
        board.publish(Map.of());

        SeatCounts firstRead = board.awaitNewerThan(SeatCounts.NEVER_READ, NO_WAIT);

        assertThat(firstRead).isNotSameAs(SeatCounts.NEVER_READ);
        assertThat(firstRead.changesSince(SeatCounts.NEVER_READ).sections()).isEmpty();
    }
}
