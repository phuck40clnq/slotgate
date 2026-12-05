package com.example.auth.domain.model;

import java.time.Instant;
import java.util.Objects;

/**
 * Whether a school's server may still use an API key; a revoked key stays revoked (ADR-0012).
 */
public sealed interface ApiKeyState {

    record Active() implements ApiKeyState {
    }

    record Revoked(Instant revokedAt) implements ApiKeyState {

        public Revoked {
            Objects.requireNonNull(revokedAt, "revokedAt");
        }
    }
}
