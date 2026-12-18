package com.example.auth.infrastructure.security.apikey;

import java.security.SecureRandom;
import java.util.Base64;

import org.springframework.stereotype.Component;

import com.example.auth.application.port.out.ApiKeySecretGeneratorPort;

@Component
public class SecureRandomApiKeySecretGenerator implements ApiKeySecretGeneratorPort {

    private static final int RANDOM_BYTES = 32;

    private final SecureRandom random = new SecureRandom();

    @Override
    public String nextSecret() {
        byte[] bytes = new byte[RANDOM_BYTES];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
