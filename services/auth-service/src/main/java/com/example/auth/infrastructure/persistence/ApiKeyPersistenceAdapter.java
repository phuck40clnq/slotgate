package com.example.auth.infrastructure.persistence;

import java.util.Optional;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionException;

import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.common.error.AuthInfrasErrorCode;
import com.example.auth.common.exception.InfrastructureException;
import com.example.auth.domain.model.ApiKey;

@Component
@RequiredArgsConstructor
public class ApiKeyPersistenceAdapter implements ApiKeyRepositoryPort {

    private final JpaApiKeyRepository repository;

    @Override
    public void save(ApiKey apiKey) {
        try {
            // Flushes at once, so that a broken constraint fails here also inside the caller's transaction.
            repository.saveAndFlush(new JpaApiKeyEntity(apiKey));
        } catch (DataIntegrityViolationException exception) {
            throw new InfrastructureException(AuthInfrasErrorCode.DATABASE_CONSTRAINT_VIOLATION, exception);
        } catch (DataAccessException exception) {
            throw new InfrastructureException(AuthInfrasErrorCode.DATABASE_UNAVAILABLE, exception);
        }
    }

    @Override
    public Optional<ApiKey> findByHash(String keyHash) {
        try {
            return repository.findByKeyHash(keyHash).map(JpaApiKeyEntity::toDomain);
        } catch (DataAccessException | TransactionException exception) {
            throw new InfrastructureException(AuthInfrasErrorCode.DATABASE_UNAVAILABLE, exception);
        }
    }

    @Override
    public Optional<ApiKey> findByIdForUpdate(UUID id) {
        try {
            return repository.findForUpdateById(id).map(JpaApiKeyEntity::toDomain);
        } catch (DataAccessException exception) {
            throw new InfrastructureException(AuthInfrasErrorCode.DATABASE_UNAVAILABLE, exception);
        }
    }
}
