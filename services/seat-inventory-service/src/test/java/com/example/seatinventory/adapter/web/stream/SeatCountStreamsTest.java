package com.example.seatinventory.adapter.web.stream;

import static com.example.seatinventory.support.SectionFixtures.SECTION_ID;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

import lombok.RequiredArgsConstructor;

class SeatCountStreamsTest {

    // Java 21 carries virtual threads on at most 256 others, so it could not run all of these while they are blocked.
    private static final int OPEN_STREAMS = 300;

    private final SeatCountBoard board = new SeatCountBoard();
    private final CountDownLatch blockedWrites = new CountDownLatch(OPEN_STREAMS);
    private final SeatCountStreams streams = new SeatCountStreams(
        board,
        new SeatStreamLimits(OPEN_STREAMS, Duration.ofSeconds(10), Duration.ofMinutes(5)),
        new BlockedWriter(blockedWrites));

    @AfterEach
    void endStreams() {
        streams.endAll();
    }

    @Test
    void runsEveryStreamWhileTheOthersAreBlockedInAWrite() throws InterruptedException {
        board.publish(Map.of(SECTION_ID, 5));

        IntStream.range(0, OPEN_STREAMS).forEach(stream -> streams.open());

        assertThat(blockedWrites.await(5, TimeUnit.SECONDS)).isTrue();
    }

    /**
     * Blocks as the web server does when a page stopped reading: in {@link Object#wait()}, which keeps its thread.
     */
    @RequiredArgsConstructor
    private static final class BlockedWriter extends ObjectMapper {

        private final transient CountDownLatch blockedWrites;

        @Override
        public String writeValueAsString(Object value) {
            Object page = new Object();
            synchronized (page) {
                blockedWrites.countDown();
                try {
                    while (true) {
                        page.wait();
                    }
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("The stream was ended", exception);
                }
            }
        }
    }
}
