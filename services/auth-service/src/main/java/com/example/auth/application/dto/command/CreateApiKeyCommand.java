package com.example.auth.application.dto.command;

import java.util.Objects;

import com.example.auth.domain.model.ApiKeyEnvironment;

public record CreateApiKeyCommand(ApiKeyEnvironment environment) {

    public CreateApiKeyCommand {
        Objects.requireNonNull(environment, "environment");
    }
}
