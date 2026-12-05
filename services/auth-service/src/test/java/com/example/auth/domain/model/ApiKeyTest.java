package com.example.auth.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.example.auth.support.ApiKeyFixtures;

class ApiKeyTest {

    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final ApiKeyState ACTIVE = new ApiKeyState.Active();

    @ParameterizedTest
    @CsvSource({
        "SANDBOX, sg_sandbox_Ab3xYz",
        "LIVE,    sg_live_-_9aZ0"
    })
    void keepsKeyPrefixOfItsEnvironment(ApiKeyEnvironment environment, String keyPrefix) {
        ApiKey apiKey = new ApiKey(ID, environment, ApiKeyFixtures.hash('a'), keyPrefix, ApiKeyFixtures.CREATED_AT,
            ACTIVE);

        assertThat(apiKey.getKeyPrefix()).isEqualTo(keyPrefix);
    }

    @ParameterizedTest
    @CsvSource({
        "SANDBOX, sg_live_Ab3xYz",
        "LIVE,    sg_sandbox_Ab3xYz",
        "SANDBOX, sg_sandbox_Ab3",
        "SANDBOX, sg_sandbox_Ab3xYz9",
        "SANDBOX, sg_sandbox_Ab3x+z",
        "SANDBOX, sg_"
    })
    void rejectsKeyPrefixThatIsNotTheStartOfAKeyOfItsEnvironment(ApiKeyEnvironment environment, String keyPrefix) {
        assertThatThrownBy(() -> new ApiKey(ID, environment, ApiKeyFixtures.hash('a'), keyPrefix,
            ApiKeyFixtures.CREATED_AT, ACTIVE))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("keyPrefix");
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "gggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg"
    })
    void rejectsKeyHashThatIsNotSha256InLowerCaseHex(String keyHash) {
        assertThatThrownBy(() -> new ApiKey(ID, ApiKeyEnvironment.SANDBOX, keyHash,
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, ACTIVE))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("keyHash");
    }

    @ParameterizedTest
    @ValueSource(longs = {0, 60})
    void keepsRevocationAtOrAfterCreation(long secondsAfterCreation) {
        ApiKeyState revoked = new ApiKeyState.Revoked(ApiKeyFixtures.CREATED_AT.plusSeconds(secondsAfterCreation));

        ApiKey apiKey = new ApiKey(ID, ApiKeyEnvironment.SANDBOX, ApiKeyFixtures.hash('a'),
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, revoked);

        assertThat(apiKey.getState()).isEqualTo(revoked);
    }

    @Test
    void rejectsRevocationBeforeCreation() {
        ApiKeyState revoked = new ApiKeyState.Revoked(ApiKeyFixtures.CREATED_AT.minusSeconds(1));

        assertThatThrownBy(() -> new ApiKey(ID, ApiKeyEnvironment.SANDBOX, ApiKeyFixtures.hash('a'),
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, revoked))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("revokedAt");
    }
}
