package com.example.auth.support;

import java.time.Instant;
import java.util.UUID;

import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.domain.model.ApiKeyGrant;
import com.example.auth.domain.model.ApiKeyState;

// Simulated keys; each hash is well-formed but hashes no real key.
public final class ApiKeyFixtures {

    public static final Instant CREATED_AT = Instant.parse("2026-12-04T08:00:00Z");
    public static final Instant REVOKED_AT = CREATED_AT.plusSeconds(60);
    public static final UUID TENANT_ID = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    public static final String SANDBOX_KEY_PREFIX = "sg_sandbox_Ab3xYz";
    // A whole sandbox key that starts with SANDBOX_KEY_PREFIX; SANDBOX_KEY_HASH is its SHA-256 from `shasum -a 256`.
    public static final String SANDBOX_KEY_RANDOM_PART = "Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz_";
    public static final String SANDBOX_KEY = "sg_sandbox_" + SANDBOX_KEY_RANDOM_PART;
    public static final String SANDBOX_KEY_HASH = "79dcad2d7c38da64dda79b50296e51170b2c1cea6e38d37fd13f4e30f6382d60";

    private ApiKeyFixtures() {
    }

    public static ApiKey sandboxKey(String id, char hashDigit) {
        return sandboxKey(id, hashDigit, new ApiKeyState.Active());
    }

    public static ApiKey revokedSandboxKey(String id, char hashDigit) {
        return sandboxKey(id, hashDigit, new ApiKeyState.Revoked(REVOKED_AT));
    }

    public static ApiKeyGrant grant(ApiKeyEnvironment environment) {
        return new ApiKeyGrant(TENANT_ID, environment);
    }

    public static String hash(char hexDigit) {
        return String.valueOf(hexDigit).repeat(64);
    }

    private static ApiKey sandboxKey(String id, char hashDigit, ApiKeyState state) {
        return new ApiKey(UUID.fromString(id), grant(ApiKeyEnvironment.SANDBOX), hash(hashDigit),
            SANDBOX_KEY_PREFIX, CREATED_AT, state);
    }
}
