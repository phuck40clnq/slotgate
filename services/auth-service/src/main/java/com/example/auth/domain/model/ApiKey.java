package com.example.auth.domain.model;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

import lombok.Getter;

/**
 * An API key that a school's server presents, known only by the SHA-256 hash of the whole key and by its first
 * characters, which let a person tell keys apart (ADR-0012).
 */
@Getter
public class ApiKey {

    private static final Pattern SHA256_HEX = Pattern.compile("[0-9a-f]{64}");
    private static final Pattern SHOWN_CHARACTERS = Pattern.compile("[A-Za-z0-9_-]{6}");

    private final UUID id;
    private final ApiKeyEnvironment environment;
    private final String keyHash;
    private final String keyPrefix;
    private final Instant createdAt;
    private final ApiKeyState state;

    public ApiKey(
        UUID id, ApiKeyEnvironment environment, String keyHash, String keyPrefix, Instant createdAt, ApiKeyState state
    ) {
        this.id = Objects.requireNonNull(id, "id");
        this.environment = Objects.requireNonNull(environment, "environment");
        this.keyHash = Objects.requireNonNull(keyHash, "keyHash");
        this.keyPrefix = Objects.requireNonNull(keyPrefix, "keyPrefix");
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt");
        this.state = Objects.requireNonNull(state, "state");
        if (state instanceof ApiKeyState.Revoked revoked && revoked.revokedAt().isBefore(createdAt)) {
            throw new IllegalArgumentException("revokedAt must not be before createdAt");
        }
        if (!SHA256_HEX.matcher(keyHash).matches()) {
            throw new IllegalArgumentException("keyHash must be 64 lower-case hexadecimal characters");
        }
        if (!keyPrefix.startsWith(environment.keyStart())
                || !SHOWN_CHARACTERS.matcher(keyPrefix.substring(environment.keyStart().length())).matches()) {
            throw new IllegalArgumentException("keyPrefix must be the start of a " + environment + " key");
        }
    }
}
