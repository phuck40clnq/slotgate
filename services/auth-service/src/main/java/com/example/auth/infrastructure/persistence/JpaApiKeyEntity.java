package com.example.auth.infrastructure.persistence;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.domain.model.ApiKeyGrant;
import com.example.auth.domain.model.ApiKeyState;

@Entity
@Table(name = "api_keys")
public class JpaApiKeyEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID tenantId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ApiKeyEnvironment environment;

    @Column(nullable = false, unique = true)
    private String keyHash;

    @Column(nullable = false)
    private String keyPrefix;

    @Column(nullable = false)
    private Instant createdAt;

    // Null while the key is active; only a revocation sets it.
    private Instant revokedAt;

    protected JpaApiKeyEntity() {} // Hibernate

    public JpaApiKeyEntity(ApiKey apiKey) {
        this.id = apiKey.getId();
        this.tenantId = apiKey.getGrant().tenantId();
        this.environment = apiKey.getGrant().environment();
        this.keyHash = apiKey.getKeyHash();
        this.keyPrefix = apiKey.getKeyPrefix();
        this.createdAt = apiKey.getCreatedAt();
        this.revokedAt = switch (apiKey.getState()) {
            case ApiKeyState.Active active -> null;
            case ApiKeyState.Revoked revoked -> revoked.revokedAt();
        };
    }

    public ApiKey toDomain() {
        ApiKeyState state = this.revokedAt == null ? new ApiKeyState.Active() : new ApiKeyState.Revoked(this.revokedAt);
        ApiKeyGrant grant = new ApiKeyGrant(this.tenantId, this.environment);
        return new ApiKey(this.id, grant, this.keyHash, this.keyPrefix, this.createdAt, state);
    }
}
