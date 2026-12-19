package com.example.auth.support;

import java.time.Instant;
import java.time.InstantSource;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Moves one second forward each time it is read, so that no two callers, not even parallel ones, get the same time.
 */
public final class TickingClock implements InstantSource {

    private final Instant start;
    private final AtomicLong ticks = new AtomicLong();

    public TickingClock(Instant start) {
        this.start = start;
    }

    @Override
    public Instant instant() {
        return start.plusSeconds(ticks.incrementAndGet());
    }
}
