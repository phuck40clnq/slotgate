package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.result.CreateApiKeyResult;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.InMemoryApiKeys;

class CreateApiKeyServiceTest {

    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-0000000000e1");
    private static final CreateApiKeyCommand SANDBOX =
        new CreateApiKeyCommand(ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX));

    private final InMemoryApiKeys apiKeys = new InMemoryApiKeys();
    private final CreateApiKeyService service = new CreateApiKeyService(apiKeys, () -> ID,
        () -> ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART, Clock.fixed(ApiKeyFixtures.CREATED_AT, ZoneOffset.UTC));

    @Test
    void returnsTheWholeKeyWithItsIdAndFirstCharacters() {
        CreateApiKeyResult result = service.create(SANDBOX);

        assertThat(result)
            .returns(ID, CreateApiKeyResult::id)
            .returns(ApiKeyFixtures.TENANT_ID, CreateApiKeyResult::tenantId)
            .returns("SANDBOX", CreateApiKeyResult::environment)
            .returns(ApiKeyFixtures.SANDBOX_KEY_PREFIX, CreateApiKeyResult::keyPrefix)
            .returns(ApiKeyFixtures.CREATED_AT, CreateApiKeyResult::createdAt)
            .returns(ApiKeyFixtures.SANDBOX_KEY, CreateApiKeyResult::key);
    }

    @Test
    void storesAnActiveKeyUnderTheHashOfTheWholeKey() {
        service.create(SANDBOX);

        assertThat(apiKeys.findByHash(ApiKeyFixtures.SANDBOX_KEY_HASH)).get()
            .returns(ID, ApiKey::getId)
            .returns(ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKey::getKeyPrefix)
            .returns(new ApiKeyState.Active(), ApiKey::getState);
    }

    @Test
    void leavesTheWholeKeyOutOfTheTextOfTheResult() {
        CreateApiKeyResult result = service.create(SANDBOX);

        assertThat(result.toString())
            .contains(ApiKeyFixtures.SANDBOX_KEY_PREFIX)
            .doesNotContain(ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART);
    }
}
