package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.InstantSource;
import java.util.List;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.port.in.CreateApiKeyUseCase;
import com.example.auth.application.port.in.RevokeApiKeyUseCase;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.ParallelCallers;
import com.example.auth.support.PostgresIntegrationTest;
import com.example.auth.support.TickingClock;

@RequiredArgsConstructor
class RevokeApiKeyConcurrencyIT extends PostgresIntegrationTest {

    private final CreateApiKeyUseCase createApiKey;
    private final RevokeApiKeyUseCase revokeApiKey;
    private final JdbcTemplate jdbc;

    @ParameterizedTest(name = "{0} parallel revocations of one key")
    @ValueSource(ints = {2, 50})
    void givesEveryParallelRevocationTheOneStoredTime(int callers) {
        UUID id = createApiKey.create(new CreateApiKeyCommand(ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX))).id();
        RevokeApiKeyCommand command = new RevokeApiKeyCommand(id);

        List<Instant> times = ParallelCallers.run(callers, () -> revokeApiKey.revoke(command).revokedAt());

        assertThat(times).hasSize(callers).containsOnly(storedRevocationTimeOf(id));
    }

    private Instant storedRevocationTimeOf(UUID id) {
        return jdbc.queryForObject("SELECT revoked_at FROM api_keys WHERE id = ?",
            (row, rowNumber) -> row.getTimestamp("revoked_at").toInstant(), id);
    }

    @TestConfiguration
    static class DistinctTimes {

        @Bean
        @Primary
        InstantSource tickingClock() {
            return new TickingClock(ApiKeyFixtures.CREATED_AT);
        }
    }
}
