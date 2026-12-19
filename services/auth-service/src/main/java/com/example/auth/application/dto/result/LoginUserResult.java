package com.example.auth.application.dto.result;

import java.util.Objects;

public record LoginUserResult(String token) {

    public LoginUserResult {
        Objects.requireNonNull(token, "token");
    }
}
