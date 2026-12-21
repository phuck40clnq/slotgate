package com.example.seatinventory.adapter.web.stream;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

import org.springframework.core.NestedExceptionUtils;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter;

import com.fasterxml.jackson.databind.ObjectMapper;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Writes the seat counts to one page as server-sent events, until the page leaves or the stream has lasted long
 * enough. It runs on a thread of its own, so a page that reads slowly blocks only itself.
 */
@RequiredArgsConstructor
@Slf4j
class SeatCountStream implements Runnable {

    // The charset only tells Spring how to encode the text; the response is already text/event-stream.
    private static final MediaType UTF_8_TEXT = new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8);
    private static final String KEEP_ALIVE = ": keep-alive\n\n";

    private final SeatCountBoard board;
    private final SeatStreamLimits limits;
    private final ObjectMapper objectMapper;
    private final ResponseBodyEmitter emitter;

    @Override
    public void run() {
        try {
            sendUntilMaxDuration();
            emitter.complete();
        } catch (InterruptedException exception) {
            // The service is stopping, and an open stream would hold its shutdown back.
            Thread.currentThread().interrupt();
            emitter.complete();
        } catch (IOException | IllegalStateException exception) {
            // Nearly always the page left, which is no failure to report, and the container ends the response itself.
            // Only the type is logged, because Spring puts the whole event in the message.
            log.debug("Seat count stream ended early: {}",
                NestedExceptionUtils.getMostSpecificCause(exception).getClass().getName());
        }
    }

    private void sendUntilMaxDuration() throws IOException, InterruptedException {
        long startedAt = System.nanoTime();
        SeatCounts sent = SeatCounts.NEVER_READ;
        Duration timeLeft = limits.maxDuration();
        while (timeLeft.isPositive()) {
            SeatCounts newest = board.awaitNewerThan(sent, shorterOf(timeLeft, limits.keepAliveInterval()));
            // One write per event: every write becomes a chunk that the gateway passes on by itself.
            emitter.send(newest == sent ? KEEP_ALIVE : toEvent(newest, sent), UTF_8_TEXT);
            sent = newest;
            timeLeft = limits.maxDuration().minusNanos(System.nanoTime() - startedAt);
        }
    }

    private String toEvent(SeatCounts newest, SeatCounts sent) throws IOException {
        return "event: seat-counts\ndata: " + objectMapper.writeValueAsString(newest.changesSince(sent)) + "\n\n";
    }

    private static Duration shorterOf(Duration first, Duration second) {
        return first.compareTo(second) < 0 ? first : second;
    }
}
