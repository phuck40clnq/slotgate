package com.example.seatinventory.adapter.web.stream;

import java.time.Duration;

/**
 * How many streams one instance serves at once, how long a stream may stay silent, and how long it may last.
 */
public record SeatStreamLimits(int openStreams, Duration keepAliveInterval, Duration maxDuration) {
}
