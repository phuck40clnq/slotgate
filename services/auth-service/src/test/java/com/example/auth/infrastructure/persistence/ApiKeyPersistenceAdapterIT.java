package com.example.auth.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import com.example.auth.common.error.AuthInfrasErrorCode;
import com.example.auth.common.exception.InfrastructureException;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;

@RequiredArgsConstructor
class ApiKeyPersistenceAdapterIT extends PostgresIntegrationTest {

    private final ApiKeyPersistenceAdapter adapter;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;

    @Test
    void findsSavedKeyByItsHash() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d1", '1');
        adapter.save(apiKey);

        Optional<ApiKey> found = adapter.findByHash(ApiKeyFixtures.hash('1'));

        assertThat(found).get()
            .returns(apiKey.getId(), ApiKey::getId)
            .returns(apiKey.getEnvironment(), ApiKey::getEnvironment)
            .returns(apiKey.getKeyPrefix(), ApiKey::getKeyPrefix)
            .returns(apiKey.getCreatedAt(), ApiKey::getCreatedAt)
            .returns(new ApiKeyState.Active(), ApiKey::getState);
    }

    @Test
    void findsNoKeyForUnknownHash() {
        Optional<ApiKey> found = adapter.findByHash(ApiKeyFixtures.hash('e'));

        assertThat(found).isEmpty();
    }

    @Test
    void findsRevokedKeyWithItsRevocationTime() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d2", '2');
        adapter.save(apiKey);
        jdbc.update("UPDATE api_keys SET revoked_at = ? WHERE id = ?",
            Timestamp.from(ApiKeyFixtures.REVOKED_AT), apiKey.getId());

        Optional<ApiKey> found = adapter.findByHash(ApiKeyFixtures.hash('2'));

        assertThat(found).get()
            .returns(apiKey.getId(), ApiKey::getId)
            .returns(new ApiKeyState.Revoked(ApiKeyFixtures.REVOKED_AT), ApiKey::getState);
    }

    @Test
    void keepsTheRevocationTimeOfASavedRevokedKey() {
        adapter.save(ApiKeyFixtures.revokedSandboxKey("00000000-0000-0000-0000-0000000000d5", '5'));

        Optional<ApiKey> found = adapter.findByHash(ApiKeyFixtures.hash('5'));

        assertThat(found).get()
            .returns(new ApiKeyState.Revoked(ApiKeyFixtures.REVOKED_AT), ApiKey::getState);
    }

    @Test
    void findsSavedKeyByItsId() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d6", '6');
        adapter.save(apiKey);

        Optional<ApiKey> found = transaction.execute(status -> adapter.findByIdForUpdate(apiKey.getId()));

        assertThat(found).get()
            .returns(ApiKeyFixtures.hash('6'), ApiKey::getKeyHash)
            .returns(new ApiKeyState.Active(), ApiKey::getState);
    }

    @Test
    void findsNoKeyForUnknownId() {
        UUID unknownId = UUID.fromString("00000000-0000-0000-0000-0000000000df");

        Optional<ApiKey> found = transaction.execute(status -> adapter.findByIdForUpdate(unknownId));

        assertThat(found).isEmpty();
    }

    @Test
    void storesTheRevocationOfAKeySavedActiveBefore() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d7", '7');
        adapter.save(apiKey);

        adapter.save(apiKey.revoke(ApiKeyFixtures.REVOKED_AT));

        assertThat(jdbc.queryForObject("SELECT revoked_at FROM api_keys WHERE id = ?", Timestamp.class,
            apiKey.getId())).isEqualTo(Timestamp.from(ApiKeyFixtures.REVOKED_AT));
    }

    @Test
    void rejectsSecondKeyWithTheSameHash() {
        adapter.save(ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d3", '3'));
        ApiKey sameHash = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000d4", '3');

        assertThatThrownBy(() -> adapter.save(sameHash))
            .isInstanceOfSatisfying(InfrastructureException.class, exception -> assertThat(exception.getErrorCode())
                .isEqualTo(AuthInfrasErrorCode.DATABASE_CONSTRAINT_VIOLATION));
    }
}
