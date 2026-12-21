package com.example.auth.domain.model;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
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
    // 32 random bytes in base64url without padding, after the start that names the environment (ADR-0012).
    private static final Pattern RANDOM_PART = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final int SHOWN_LENGTH = 6;

    private final UUID id;
    private final ApiKeyGrant grant;
    private final String keyHash;
    private final String keyPrefix;
    private final Instant createdAt;
    private final ApiKeyState state;

    public ApiKey(
        UUID id, ApiKeyGrant grant, String keyHash, String keyPrefix, Instant createdAt, ApiKeyState state
    ) {
        this.id = Objects.requireNonNull(id, "id");
        this.grant = Objects.requireNonNull(grant, "grant");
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
        ApiKeyEnvironment environment = grant.environment();
        if (!keyPrefix.startsWith(environment.keyStart())
                || !SHOWN_CHARACTERS.matcher(keyPrefix.substring(environment.keyStart().length())).matches()) {
            throw new IllegalArgumentException("keyPrefix must be the start of a " + environment + " key");
        }
    }

    /**
     * Makes an active key from a whole new key, of which it keeps only the hash and the first characters.
     */
    public static ApiKey issue(UUID id, ApiKeyGrant grant, String key, Instant createdAt) {
        Objects.requireNonNull(grant, "grant");
        Objects.requireNonNull(key, "key");
        ApiKeyEnvironment environment = grant.environment();
        if (!key.startsWith(environment.keyStart())
                || !RANDOM_PART.matcher(key.substring(environment.keyStart().length())).matches()) {
            throw new IllegalArgumentException("key must be a whole " + environment + " key");
        }
        String keyPrefix = key.substring(0, environment.keyStart().length() + SHOWN_LENGTH);
        return new ApiKey(id, grant, hashOf(key), keyPrefix, createdAt, new ApiKeyState.Active());
    }

    /**
     * The SHA-256 of a whole key in lower-case hexadecimal, under which a presented key is looked up.
     */
    public static String hashOf(String key) {
        Objects.requireNonNull(key, "key");
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Every Java platform must provide SHA-256", exception);
        }
    }

    /**
     * Revokes the key at the given time; a key revoked before keeps its first revocation time.
     */
    public ApiKey revoke(Instant revokedAt) {
        return switch (state) {
            case ApiKeyState.Active active ->
                new ApiKey(id, grant, keyHash, keyPrefix, createdAt, new ApiKeyState.Revoked(revokedAt));
            case ApiKeyState.Revoked revoked -> this;
        };
    }
}
