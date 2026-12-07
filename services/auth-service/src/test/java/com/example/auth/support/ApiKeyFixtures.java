package com.example.auth.support;

import java.time.Instant;
import java.util.UUID;

import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.domain.model.ApiKeyState;

// Simulated keys; each hash is well-formed but hashes no real key.
public final class ApiKeyFixtures {

    public static final Instant CREATED_AT = Instant.parse("2026-12-04T08:00:00Z");
    public static final Instant REVOKED_AT = CREATED_AT.plusSeconds(60);
    public static final String SANDBOX_KEY_PREFIX = "sg_sandbox_Ab3xYz";

    private ApiKeyFixtures() {
    }

    public static ApiKey sandboxKey(String id, char hashDigit) {
        return sandboxKey(id, hashDigit, new ApiKeyState.Active());
    }

    public static ApiKey revokedSandboxKey(String id, char hashDigit) {
        return sandboxKey(id, hashDigit, new ApiKeyState.Revoked(REVOKED_AT));
    }

    public static String hash(char hexDigit) {
        return String.valueOf(hexDigit).repeat(64);
    }

    private static ApiKey sandboxKey(String id, char hashDigit, ApiKeyState state) {
        return new ApiKey(UUID.fromString(id), ApiKeyEnvironment.SANDBOX, hash(hashDigit), SANDBOX_KEY_PREFIX,
            CREATED_AT, state);
    }
}
