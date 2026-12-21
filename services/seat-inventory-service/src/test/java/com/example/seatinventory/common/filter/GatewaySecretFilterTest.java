package com.example.seatinventory.common.filter;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.fasterxml.jackson.databind.ObjectMapper;

class GatewaySecretFilterTest {

    @ParameterizedTest(name = "secret \"{0}\"")
    @ValueSource(strings = {"", "31-characters-is-one-too-short."})
    void refusesSecretThatIsTooShortWithoutNamingIt(String secret) {
        assertThatThrownBy(() -> new GatewaySecretFilter(secret, new ObjectMapper()))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessage("GATEWAY_SECRET must have at least 32 characters");
    }
}
