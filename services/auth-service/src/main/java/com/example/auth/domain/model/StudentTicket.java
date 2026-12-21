package com.example.auth.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

/**
 * Lets the browser of one student call Slot Gate for a short time, on the word of the school whose API key asked for
 * it (ADR-0012).
 */
public record StudentTicket(UUID id, UUID studentId, ApiKey apiKey, Instant issuedAt) {

    private static final Duration LIFETIME = Duration.ofMinutes(15);

    public StudentTicket {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(studentId, "studentId");
        Objects.requireNonNull(apiKey, "apiKey");
        Objects.requireNonNull(issuedAt, "issuedAt");
        if (!(apiKey.getState() instanceof ApiKeyState.Active)) {
            throw new IllegalArgumentException("apiKey must be active");
        }
        // The claims of a JWT count whole seconds, and the caller must read the same times as the gateway does.
        issuedAt = issuedAt.truncatedTo(ChronoUnit.SECONDS);
    }

    public Instant expiresAt() {
        return issuedAt.plus(LIFETIME);
    }
}
