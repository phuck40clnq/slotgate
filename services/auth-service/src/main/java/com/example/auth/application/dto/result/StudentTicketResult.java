package com.example.auth.application.dto.result;

import java.time.Instant;
import java.util.Objects;

public record StudentTicketResult(String ticket, Instant expiresAt) {

    public StudentTicketResult {
        Objects.requireNonNull(ticket, "ticket");
        Objects.requireNonNull(expiresAt, "expiresAt");
    }

    // Leaves the ticket out, because whoever reads it in a log can act as the student until it expires.
    @Override
    public String toString() {
        return "StudentTicketResult[expiresAt=" + expiresAt + "]";
    }
}
