package com.example.auth.application.dto.command;

import java.util.Objects;
import java.util.UUID;

public record RevokeApiKeyCommand(UUID id) {

    public RevokeApiKeyCommand {
        Objects.requireNonNull(id, "id");
    }
}
