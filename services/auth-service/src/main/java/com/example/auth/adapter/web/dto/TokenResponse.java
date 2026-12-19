package com.example.auth.adapter.web.dto;

import java.util.Objects;

/**
 * Response DTO representing an authentication token.
 * <p>
 * Returned by the login and registration endpoints to the client.
 * Contains the access token used for subsequent authenticated requests.
 * </p>
 */
public record TokenResponse(String token) {

    public TokenResponse {
        Objects.requireNonNull(token, "token");
    }
}
