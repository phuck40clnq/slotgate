package com.example.auth.infrastructure.persistence;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaApiKeyRepository extends JpaRepository<JpaApiKeyEntity, UUID> {
    Optional<JpaApiKeyEntity> findByKeyHashAndRevokedAtIsNull(String keyHash);
}
