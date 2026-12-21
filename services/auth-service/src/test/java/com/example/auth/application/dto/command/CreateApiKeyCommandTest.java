package com.example.auth.application.dto.command;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Optional;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.support.ApiKeyFixtures;

class CreateApiKeyCommandTest {

    @ParameterizedTest
    @CsvSource({"sandbox, SANDBOX", "live, LIVE"})
    void namesAnEnvironmentInLowerCase(String name, ApiKeyEnvironment environment) {
        Optional<CreateApiKeyCommand> command = CreateApiKeyCommand.forTenant(ApiKeyFixtures.TENANT_ID, name);

        assertThat(command).contains(new CreateApiKeyCommand(ApiKeyFixtures.grant(environment)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"SANDBOX", "Live", " sandbox", "sandbox,live", "test", ""})
    void makesNoCommandForAnyOtherName(String name) {
        Optional<CreateApiKeyCommand> command = CreateApiKeyCommand.forTenant(ApiKeyFixtures.TENANT_ID, name);

        assertThat(command).isEmpty();
    }
}
