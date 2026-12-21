package com.example.auth.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.InstantSource;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.port.in.CreateApiKeyUseCase;
import com.example.auth.application.port.in.RevokeApiKeyUseCase;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;
import com.example.auth.support.TickingClock;

// Gives the service a time in nanoseconds, as Linux does; macOS gives microseconds, which hide a lost digit.
@RequiredArgsConstructor
class ClockConfigIT extends PostgresIntegrationTest {

    private final CreateApiKeyUseCase createApiKey;
    private final RevokeApiKeyUseCase revokeApiKey;

    @Test
    void givesOneRevocationTheSameTimeBeforeAndAfterItIsStored() {
        UUID id = createApiKey.create(new CreateApiKeyCommand(ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX))).id();
        RevokeApiKeyCommand command = new RevokeApiKeyCommand(id);
        Instant firstAnswer = revokeApiKey.revoke(command).revokedAt();

        Instant laterAnswer = revokeApiKey.revoke(command).revokedAt();

        assertThat(laterAnswer).isEqualTo(firstAnswer);
    }

    @TestConfiguration
    static class NanosecondTime {

        @Bean
        @Primary
        InstantSource nanosecondTime() {
            return new TickingClock(Instant.parse("2026-12-19T08:00:00.123456789Z"));
        }
    }
}
