package com.example.auth.support;

import java.time.Instant;
import java.util.UUID;

import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;

// Simulated keys; each hash is well-formed but hashes no real key.
public final class ApiKeyFixtures {

    public static final Instant CREATED_AT = Instant.parse("2026-12-04T08:00:00Z");
    public static final String SANDBOX_KEY_PREFIX = "sg_sandbox_Ab3xYz";

    private ApiKeyFixtures() {
    }

    public static ApiKey sandboxKey(String id, char hashDigit) {
        return new ApiKey(UUID.fromString(id), ApiKeyEnvironment.SANDBOX, hash(hashDigit), SANDBOX_KEY_PREFIX,
            CREATED_AT);
    }

    public static String hash(char hexDigit) {
        return String.valueOf(hexDigit).repeat(64);
    }
}
