package com.example.auth.infrastructure.security.apikey;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Base64;

import org.junit.jupiter.api.Test;

class SecureRandomApiKeySecretGeneratorTest {

    private final SecureRandomApiKeySecretGenerator generator = new SecureRandomApiKeySecretGenerator();

    @Test
    void makes32RandomBytesInBase64UrlWithoutPadding() {
        String secret = generator.nextSecret();

        assertThat(secret).matches("[A-Za-z0-9_-]{43}");
        assertThat(Base64.getUrlDecoder().decode(secret)).hasSize(32);
    }
}
