package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.dto.result.RevokeApiKeyResult;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.InMemoryApiKeys;

class RevokeApiKeyServiceTest {

    private static final Instant NOW = ApiKeyFixtures.REVOKED_AT.plusSeconds(3600);

    private final InMemoryApiKeys apiKeys = new InMemoryApiKeys();
    private final RevokeApiKeyService service = new RevokeApiKeyService(apiKeys, Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void revokesAnActiveKeyAtTheTimeOfTheClock() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000f1", '1');
        apiKeys.save(apiKey);

        RevokeApiKeyResult result = service.revoke(new RevokeApiKeyCommand(apiKey.getId()));

        assertThat(result).isEqualTo(new RevokeApiKeyResult(apiKey.getId(), apiKey.getKeyPrefix(), NOW));
        assertThat(apiKeys.findByHash(apiKey.getKeyHash())).get()
            .returns(new ApiKeyState.Revoked(NOW), ApiKey::getState);
    }

    @Test
    void keepsTheFirstRevocationTimeOfAKeyRevokedBefore() {
        ApiKey apiKey = ApiKeyFixtures.revokedSandboxKey("00000000-0000-0000-0000-0000000000f2", '2');
        apiKeys.save(apiKey);

        RevokeApiKeyResult result = service.revoke(new RevokeApiKeyCommand(apiKey.getId()));

        assertThat(result.revokedAt()).isEqualTo(ApiKeyFixtures.REVOKED_AT);
        assertThat(apiKeys.findByHash(apiKey.getKeyHash())).get()
            .returns(new ApiKeyState.Revoked(ApiKeyFixtures.REVOKED_AT), ApiKey::getState);
    }

    @Test
    void rejectsAnIdThatNoKeyHas() {
        RevokeApiKeyCommand command = new RevokeApiKeyCommand(UUID.fromString("00000000-0000-0000-0000-0000000000f3"));

        assertThatThrownBy(() -> service.revoke(command))
            .isInstanceOfSatisfying(BusinessException.class, exception -> assertThat(exception.getErrorCode())
                .isEqualTo(AuthBusinessErrorCode.API_KEY_NOT_FOUND));
    }
}
