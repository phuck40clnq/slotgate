package com.example.seatinventory.adapter.web.stream;

import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;

import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter;

import com.example.seatinventory.common.error.SeatInventoryBusinessErrorCode;
import com.example.seatinventory.common.exception.BusinessException;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Opens the seat count streams of this instance, up to its limit. See ADR-0019.
 */
@Component
public class SeatCountStreams {

    private final SeatCountBoard board;
    private final SeatStreamLimits limits;
    private final ObjectMapper objectMapper;
    private final Semaphore freePlaces;
    // Not virtual threads: a blocked write keeps the carrier of a virtual thread, and Java 21 has at most 256 carriers,
    // so that many pages that stop reading would stop the streams of all others.
    private final ExecutorService streamThreads =
        Executors.newThreadPerTaskExecutor(Thread.ofPlatform().daemon().name("seat-stream-", 0).factory());

    SeatCountStreams(SeatCountBoard board, SeatStreamLimits limits, ObjectMapper objectMapper) {
        this.board = board;
        this.limits = limits;
        this.objectMapper = objectMapper;
        this.freePlaces = new Semaphore(limits.openStreams());
    }

    /**
     * Opens one stream, which starts with every section and then follows the changes.
     *
     * @throws BusinessException {@code SEAT_STREAM_LIMIT_REACHED} when the limit of streams is open
     */
    public ResponseBodyEmitter open() {
        if (!freePlaces.tryAcquire()) {
            throw new BusinessException(
                SeatInventoryBusinessErrorCode.SEAT_STREAM_LIMIT_REACHED, Map.of("limit", limits.openStreams()));
        }
        // The stream ends itself at its maximum duration; the container steps in only if a write still hangs then.
        ResponseBodyEmitter emitter =
            new ResponseBodyEmitter(limits.maxDuration().plus(limits.keepAliveInterval()).toMillis());
        SeatCountStream stream = new SeatCountStream(board, limits, objectMapper, emitter);
        streamThreads.execute(() -> {
            try {
                stream.run();
            } finally {
                freePlaces.release();
            }
        });
        return emitter;
    }

    boolean isAnyOpen() {
        return freePlaces.availablePermits() < limits.openStreams();
    }

    /**
     * Ends every stream before the web server waits for open requests to finish.
     */
    @EventListener(ContextClosedEvent.class)
    void endAll() {
        streamThreads.shutdownNow();
    }
}
