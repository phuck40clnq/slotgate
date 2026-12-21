package com.example.auth.application.dto.result;

import java.util.Objects;

public record RegisterUserResult(String token) {

    public RegisterUserResult {
        Objects.requireNonNull(token, "token");
    }
}
