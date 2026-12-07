package com.example.auth.domain.model;

/**
 * The environment an API key belongs to, which the start of the key names (ADR-0012).
 */
public enum ApiKeyEnvironment {

    SANDBOX("sg_sandbox_"),
    LIVE("sg_live_");

    private final String keyStart;

    ApiKeyEnvironment(String keyStart) {
        this.keyStart = keyStart;
    }

    public String keyStart() {
        return keyStart;
    }
}
