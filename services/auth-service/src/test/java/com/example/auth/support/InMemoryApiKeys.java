package com.example.auth.support;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.domain.model.ApiKey;

/**
 * Keeps API keys in a map, for tests of the use cases.
 */
public final class InMemoryApiKeys implements ApiKeyRepositoryPort {

    private final Map<UUID, ApiKey> keys = new HashMap<>();

    @Override
    public void save(ApiKey apiKey) {
        keys.put(apiKey.getId(), apiKey);
    }

    @Override
    public Optional<ApiKey> findByHash(String keyHash) {
        return keys.values().stream().filter(apiKey -> apiKey.getKeyHash().equals(keyHash)).findFirst();
    }

    @Override
    public Optional<ApiKey> findByIdForUpdate(UUID id) {
        return Optional.ofNullable(keys.get(id));
    }
}
