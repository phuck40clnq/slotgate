package com.example.auth.application.dto.command;

import java.util.Objects;

/**
 * Request DTO for user login.
 * <p>
 * Represents the data sent by the client to authenticate a user.
 * Contains the user's email and password.
 * </p>
 *
 * @param email the user's email address, must not be null
 * @param password the user's password, must not be null
 */
public record LoginUserCommand(String email, String password) {

    public LoginUserCommand {
        Objects.requireNonNull(email, "email");
        Objects.requireNonNull(password, "password");
    }
}
