package com.example.auth.application.dto.result;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import com.example.auth.domain.model.ApiKey;

/**
 * A new API key with the whole key, which Slot Gate never stores and shows only this once (ADR-0012).
 */
public record CreateApiKeyResult(
    UUID id, UUID tenantId, String environment, String keyPrefix, Instant createdAt, String key
) {

    public CreateApiKeyResult {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(tenantId, "tenantId");
        Objects.requireNonNull(environment, "environment");
        Objects.requireNonNull(keyPrefix, "keyPrefix");
        Objects.requireNonNull(createdAt, "createdAt");
        Objects.requireNonNull(key, "key");
    }

    public static CreateApiKeyResult of(ApiKey apiKey, String key) {
        return new CreateApiKeyResult(apiKey.getId(), apiKey.getGrant().tenantId(),
            apiKey.getGrant().environment().name(), apiKey.getKeyPrefix(), apiKey.getCreatedAt(), key);
    }

    // Leaves the key out, so that logging this result by mistake does not write the key to a log.
    @Override
    public String toString() {
        return "CreateApiKeyResult[id=" + id + ", tenantId=" + tenantId + ", environment=" + environment
            + ", keyPrefix=" + keyPrefix + ", createdAt=" + createdAt + "]";
    }
}
