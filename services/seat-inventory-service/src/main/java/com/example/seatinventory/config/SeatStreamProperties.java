package com.example.seatinventory.config;

import java.time.Duration;

import org.hibernate.validator.constraints.time.DurationMax;
import org.hibernate.validator.constraints.time.DurationMin;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

// The contract promises pages a sign of life at least every 15 seconds and an end after at most 5 minutes. The lower
// bounds catch a number without a unit, which Spring reads as milliseconds: streams would send without a pause.
@ConfigurationProperties(prefix = "seat-stream")
@Validated
public record SeatStreamProperties(
    @PositiveOrZero int limit,
    @NotNull @DurationMin(millis = 100) @DurationMax(seconds = 15) Duration keepAliveInterval,
    @NotNull @DurationMin(seconds = 1) @DurationMax(minutes = 5) Duration maxDuration
) {
}
