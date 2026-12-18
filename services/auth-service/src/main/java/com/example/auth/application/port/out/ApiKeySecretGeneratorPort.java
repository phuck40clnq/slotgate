package com.example.auth.application.port.out;

/**
 * Creates the random part of a new API key: 32 secure random bytes in base64url without padding (ADR-0012).
 */
public interface ApiKeySecretGeneratorPort {

    String nextSecret();
}
