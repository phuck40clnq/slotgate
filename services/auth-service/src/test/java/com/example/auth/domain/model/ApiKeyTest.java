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
    private static final ApiKeyGrant SANDBOX = ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX);
    private static final ApiKeyState ACTIVE = new ApiKeyState.Active();

    @ParameterizedTest
    @CsvSource({
        "SANDBOX, sg_sandbox_Ab3xYz",
        "LIVE,    sg_live_-_9aZ0"
    })
    void keepsKeyPrefixOfItsEnvironment(ApiKeyEnvironment environment, String keyPrefix) {
        ApiKey apiKey = new ApiKey(ID, ApiKeyFixtures.grant(environment), ApiKeyFixtures.hash('a'), keyPrefix,
            ApiKeyFixtures.CREATED_AT, ACTIVE);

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
        assertThatThrownBy(() -> new ApiKey(ID, ApiKeyFixtures.grant(environment), ApiKeyFixtures.hash('a'),
            keyPrefix, ApiKeyFixtures.CREATED_AT, ACTIVE))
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
        assertThatThrownBy(() -> new ApiKey(ID, SANDBOX, keyHash,
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, ACTIVE))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("keyHash");
    }

    @ParameterizedTest
    @ValueSource(longs = {0, 60})
    void keepsRevocationAtOrAfterCreation(long secondsAfterCreation) {
        ApiKeyState revoked = new ApiKeyState.Revoked(ApiKeyFixtures.CREATED_AT.plusSeconds(secondsAfterCreation));

        ApiKey apiKey = new ApiKey(ID, SANDBOX, ApiKeyFixtures.hash('a'),
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, revoked);

        assertThat(apiKey.getState()).isEqualTo(revoked);
    }

    @Test
    void rejectsRevocationBeforeCreation() {
        ApiKeyState revoked = new ApiKeyState.Revoked(ApiKeyFixtures.CREATED_AT.minusSeconds(1));

        assertThatThrownBy(() -> new ApiKey(ID, SANDBOX, ApiKeyFixtures.hash('a'),
            ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKeyFixtures.CREATED_AT, revoked))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("revokedAt");
    }

    @Test
    void issuesAnActiveKeyThatKeepsOnlyTheHashAndTheFirstCharactersOfTheKey() {
        ApiKey apiKey = ApiKey.issue(ID, SANDBOX, ApiKeyFixtures.SANDBOX_KEY,
            ApiKeyFixtures.CREATED_AT);

        assertThat(apiKey)
            .returns(ApiKeyFixtures.SANDBOX_KEY_HASH, ApiKey::getKeyHash)
            .returns(ApiKeyFixtures.SANDBOX_KEY_PREFIX, ApiKey::getKeyPrefix)
            .returns(ApiKeyFixtures.CREATED_AT, ApiKey::getCreatedAt)
            .returns(ACTIVE, ApiKey::getState);
    }

    @Test
    void issuesALiveKeyUnderTheStartOfLiveKeys() {
        ApiKey apiKey = ApiKey.issue(ID, ApiKeyFixtures.grant(ApiKeyEnvironment.LIVE),
            "sg_live_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz_", ApiKeyFixtures.CREATED_AT);

        assertThat(apiKey.getKeyPrefix()).isEqualTo("sg_live_Ab3xYz");
    }

    @ParameterizedTest
    @CsvSource({
        "LIVE,    sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz_",
        "SANDBOX, sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz",
        "SANDBOX, sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz_0",
        "SANDBOX, sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz+",
        "SANDBOX, sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxy=="
    })
    void rejectsAKeyThatIsNotAWholeKeyOfItsEnvironment(ApiKeyEnvironment environment, String key) {
        assertThatThrownBy(() -> ApiKey.issue(ID, ApiKeyFixtures.grant(environment), key,
            ApiKeyFixtures.CREATED_AT))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("whole");
    }

    @Test
    void hashesAKeyWithSha256InLowerCaseHex() {
        String hash = ApiKey.hashOf("abc");

        assertThat(hash).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void revokesAnActiveKeyAtTheGivenTime() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000c2", 'a');

        ApiKey revoked = apiKey.revoke(ApiKeyFixtures.REVOKED_AT);

        assertThat(revoked)
            .returns(apiKey.getId(), ApiKey::getId)
            .returns(new ApiKeyState.Revoked(ApiKeyFixtures.REVOKED_AT), ApiKey::getState);
    }

    @Test
    void keepsTheFirstRevocationTimeWhenRevokedAgain() {
        ApiKey apiKey = ApiKeyFixtures.revokedSandboxKey("00000000-0000-0000-0000-0000000000c3", 'a');

        ApiKey revokedAgain = apiKey.revoke(ApiKeyFixtures.REVOKED_AT.plusSeconds(60));

        assertThat(revokedAgain.getState()).isEqualTo(new ApiKeyState.Revoked(ApiKeyFixtures.REVOKED_AT));
    }
}
