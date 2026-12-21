package com.example.auth.application.dto.command;

import java.util.Arrays;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.domain.model.ApiKeyGrant;

public record CreateApiKeyCommand(ApiKeyGrant grant) {

    public CreateApiKeyCommand {
        Objects.requireNonNull(grant, "grant");
    }

    /**
     * Makes the command for a tenant and the environment {@code sandbox} or {@code live}, and nothing for any other
     * name.
     */
    public static Optional<CreateApiKeyCommand> forTenant(UUID tenantId, String environmentName) {
        return Arrays.stream(ApiKeyEnvironment.values())
            .filter(environment -> environment.name().toLowerCase(Locale.ROOT).equals(environmentName))
            .findFirst()
            .map(environment -> new CreateApiKeyCommand(new ApiKeyGrant(tenantId, environment)));
    }
}
