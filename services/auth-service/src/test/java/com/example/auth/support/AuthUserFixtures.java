package com.example.auth.support;

import java.util.UUID;

import com.example.auth.domain.model.AuthUser;

// Simulated users. No real hasher made PASSWORD_HASH; tests that check a password pair it with PASSWORD themselves.
public final class AuthUserFixtures {

    public static final String PASSWORD = "simulated-password";
    public static final String PASSWORD_HASH = "$2a$10$simulatedhashsimulatedhashsimulatedhashsimulatedhash.";

    private AuthUserFixtures() {
    }

    public static AuthUser user(String id, String email) {
        return new AuthUser(UUID.fromString(id), email, PASSWORD_HASH);
    }
}
