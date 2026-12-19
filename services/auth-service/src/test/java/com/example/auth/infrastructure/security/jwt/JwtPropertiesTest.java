package com.example.auth.infrastructure.security.jwt;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;

class JwtPropertiesTest {

    private static final Resource UNUSED_KEY = new ByteArrayResource(new byte[0]);

    @ParameterizedTest
    @ValueSource(longs = {0, -1})
    void rejectsAnAccessTokenLifetimeThatIsNotPositive(long seconds) {
        assertThatThrownBy(() -> new JwtProperties("http://localhost/unused-jwks", seconds, List.of("gateway"),
            UNUSED_KEY, UNUSED_KEY))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("accessTokenExp");
    }
}
