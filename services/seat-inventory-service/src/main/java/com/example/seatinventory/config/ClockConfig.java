package com.example.seatinventory.config;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.time.ZoneOffset;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ClockConfig {

    // A TIMESTAMPTZ column keeps microseconds: a finer time, as Linux gives, would change once stored and read back.
    private static final Duration DATABASE_PRECISION = Duration.ofNanos(1_000);

    @Bean
    InstantSource systemTime() {
        return Instant::now;
    }

    @Bean
    Clock clock(InstantSource systemTime) {
        return Clock.tick(systemTime.withZone(ZoneOffset.UTC), DATABASE_PRECISION);
    }
}
