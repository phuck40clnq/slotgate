package com.example.auth.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Timestamp;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;

@RequiredArgsConstructor
class ApiKeysTableIT extends PostgresIntegrationTest {

    private static final String INSERT = """
        INSERT INTO api_keys (id, tenant_id, environment, key_hash, key_prefix, created_at, revoked_at)
        VALUES (?, '00000000-0000-0000-0000-0000000000aa', ?, ?, ?, ?, ?)
        """;

    private final JdbcTemplate jdbc;

    @ParameterizedTest
    @CsvSource({
        "00000000-0000-0000-0000-0000000000e1, TEST, 5, sg_sandbox_Ab3xYz, 60, api_keys_environment_is_known",
        "00000000-0000-0000-0000-0000000000e2, SANDBOX, A, sg_sandbox_Ab3xYz, 60, api_keys_key_hash_is_sha256_hex",
        "00000000-0000-0000-0000-0000000000e3, SANDBOX, 6, sg_sandbox_Ab3, 60, api_keys_key_prefix_matches_environment",
        "00000000-0000-0000-0000-0000000000e5, SANDBOX, 8, sg_live_Ab3xYz, 60, api_keys_key_prefix_matches_environment",
        "00000000-0000-0000-0000-0000000000e4, SANDBOX, 7, sg_sandbox_Ab3xYz, -60, api_keys_revoked_after_created"
    })
    void rejectsRowThatBreaksAConstraint(
        UUID id, String environment, char hashDigit, String keyPrefix, long revokedAfterSeconds, String constraint
    ) {
        Timestamp createdAt = Timestamp.from(ApiKeyFixtures.CREATED_AT);
        Timestamp revokedAt = Timestamp.from(ApiKeyFixtures.CREATED_AT.plusSeconds(revokedAfterSeconds));

        assertThatThrownBy(() -> jdbc.update(INSERT, id, environment, ApiKeyFixtures.hash(hashDigit), keyPrefix,
            createdAt, revokedAt))
            .isInstanceOf(DataIntegrityViolationException.class)
            .hasMessageContaining(constraint);
    }

    @Test
    void rejectsAnActiveKeyOfNoTenant() {
        UUID id = UUID.fromString("00000000-0000-0000-0000-0000000000e6");

        assertThatThrownBy(() -> jdbc.update("""
            INSERT INTO api_keys (id, tenant_id, environment, key_hash, key_prefix, created_at)
            VALUES (?, '00000000-0000-0000-0000-000000000000', 'SANDBOX', ?, ?, ?)
            """, id, ApiKeyFixtures.hash('9'), ApiKeyFixtures.SANDBOX_KEY_PREFIX,
            Timestamp.from(ApiKeyFixtures.CREATED_AT)))
            .isInstanceOf(DataIntegrityViolationException.class)
            .hasMessageContaining("api_keys_active_key_has_a_tenant");
    }
}
