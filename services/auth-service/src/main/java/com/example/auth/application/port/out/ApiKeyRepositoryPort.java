package com.example.auth.application.port.out;

import java.util.Optional;

import com.example.auth.domain.model.ApiKey;

/**
 * Stores the API keys of school servers and finds them by the hash of the whole key.
 */
public interface ApiKeyRepositoryPort {

    /**
     * Stores a key with its state; a new key is active until it is revoked.
     */
    void save(ApiKey apiKey);

    /**
     * Finds the key with this SHA-256 hash, also a revoked one, so a caller can tell a revoked key from an unknown one.
     */
    Optional<ApiKey> findByHash(String keyHash);
}
