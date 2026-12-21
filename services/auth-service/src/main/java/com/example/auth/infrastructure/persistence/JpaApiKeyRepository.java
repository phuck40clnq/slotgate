package com.example.auth.infrastructure.persistence;

import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface JpaApiKeyRepository extends JpaRepository<JpaApiKeyEntity, UUID> {
    Optional<JpaApiKeyEntity> findByKeyHash(String keyHash);

    // Takes a PostgreSQL row lock; a transaction that waited for it reads the row as the other one committed it.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<JpaApiKeyEntity> findForUpdateById(UUID id);
}
