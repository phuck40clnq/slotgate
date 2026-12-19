package com.example.auth.application.dto.command;

import java.util.Arrays;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

import com.example.auth.domain.model.ApiKeyEnvironment;

public record CreateApiKeyCommand(ApiKeyEnvironment environment) {

    public CreateApiKeyCommand {
        Objects.requireNonNull(environment, "environment");
    }

    /**
     * Makes the command for the environment {@code sandbox} or {@code live}, and nothing for any other name.
     */
    public static Optional<CreateApiKeyCommand> forEnvironment(String name) {
        return Arrays.stream(ApiKeyEnvironment.values())
            .filter(environment -> environment.name().toLowerCase(Locale.ROOT).equals(name))
            .findFirst()
            .map(CreateApiKeyCommand::new);
    }
}
