package com.example.auth.domain.model;

import java.util.Objects;
import java.util.UUID;

/**
 * What an API key gives its holder: to act for one tenant, in one environment (ADR-0012, ADR-0015).
 */
public record ApiKeyGrant(UUID tenantId, ApiKeyEnvironment environment) {

    public ApiKeyGrant {
        Objects.requireNonNull(tenantId, "tenantId");
        Objects.requireNonNull(environment, "environment");
    }
}
