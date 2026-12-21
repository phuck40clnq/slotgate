package com.example.gateway.filter.gatewaysecret;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class GatewaySecretFilterTest {

    @ParameterizedTest(name = "secret \"{0}\"")
    @ValueSource(strings = {"", "31-characters-is-one-too-short."})
    void refusesSecretThatIsTooShortWithoutNamingIt(String secret) {
        assertThatThrownBy(() -> new GatewaySecretFilter(secret))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessage("GATEWAY_SECRET must have at least 32 characters");
    }
}
