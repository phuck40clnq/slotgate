package com.example.auth.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;

import lombok.RequiredArgsConstructor;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;

// Migrates a schema of its own that already holds keys, as SVC-15 asks of a migration that writes data.
@RequiredArgsConstructor
class ApiKeyTenantMigrationIT extends PostgresIntegrationTest {

    private static final String SCHEMA = "before_tenants";

    private final JdbcTemplate jdbc;

    @Test
    void revokesTheKeysMadeBeforeKeysHadATenant() {
        migrateTo("2");
        insertKey("00000000-0000-0000-0000-000000000131", 'a', null);
        insertKey("00000000-0000-0000-0000-000000000132", 'b', ApiKeyFixtures.REVOKED_AT);

        migrateTo("3");

        assertThat(jdbc.queryForList("SELECT DISTINCT tenant_id::text FROM before_tenants.api_keys", String.class))
            .containsExactly("00000000-0000-0000-0000-000000000000");
        assertThat(revokedAt("00000000-0000-0000-0000-000000000131")).isAfter(ApiKeyFixtures.CREATED_AT);
        assertThat(revokedAt("00000000-0000-0000-0000-000000000132")).isEqualTo(ApiKeyFixtures.REVOKED_AT);
    }

    private void migrateTo(String version) {
        FluentConfiguration configuration = Flyway.configure()
            .dataSource(jdbc.getDataSource())
            .schemas(SCHEMA)
            .target(version);
        configuration.load().migrate();
    }

    private void insertKey(String id, char hashDigit, Instant revokedAt) {
        jdbc.update("""
            INSERT INTO before_tenants.api_keys (id, environment, key_hash, key_prefix, created_at, revoked_at)
            VALUES (?::uuid, 'SANDBOX', ?, ?, ?, ?)
            """, id, ApiKeyFixtures.hash(hashDigit), ApiKeyFixtures.SANDBOX_KEY_PREFIX,
            Timestamp.from(ApiKeyFixtures.CREATED_AT), revokedAt == null ? null : Timestamp.from(revokedAt));
    }

    private Instant revokedAt(String id) {
        Map<String, Object> row =
            jdbc.queryForMap("SELECT revoked_at FROM before_tenants.api_keys WHERE id = ?::uuid", id);
        return ((Timestamp) row.get("revoked_at")).toInstant();
    }
}
