package com.example.auth.application.dto.result;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;

/**
 * A revoked API key, with the time it was first revoked.
 */
public record RevokeApiKeyResult(UUID id, String keyPrefix, Instant revokedAt) {

    public RevokeApiKeyResult {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(keyPrefix, "keyPrefix");
        Objects.requireNonNull(revokedAt, "revokedAt");
    }

    public static RevokeApiKeyResult from(ApiKey revokedKey) {
        if (!(revokedKey.getState() instanceof ApiKeyState.Revoked revoked)) {
            throw new IllegalArgumentException("revokedKey must be revoked");
        }
        return new RevokeApiKeyResult(revokedKey.getId(), revokedKey.getKeyPrefix(), revoked.revokedAt());
    }
}
