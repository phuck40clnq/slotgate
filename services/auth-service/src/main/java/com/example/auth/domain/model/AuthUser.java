package com.example.auth.domain.model;

import java.util.Objects;
import java.util.UUID;

import lombok.Getter;

/**
 * Domain model representing an authenticated user.
 * <p>
 * This model contains authentication-related information only,
 * such as user identifier, email, and password hash.
 * It does not include profile or business-related data.
 * </p>
 */
@Getter
public class AuthUser {

    /** Unique identifier of the user. */
    private final UUID id;

    /** Email address used as the user's login identifier. */
    private final String email;

    /** Hashed password used for authentication. */
    private final String passwordHash;

    public AuthUser(UUID id, String email, String passwordHash) {
        this.id = Objects.requireNonNull(id, "id");
        this.email = Objects.requireNonNull(email, "email");
        this.passwordHash = Objects.requireNonNull(passwordHash, "passwordHash");
    }
}
