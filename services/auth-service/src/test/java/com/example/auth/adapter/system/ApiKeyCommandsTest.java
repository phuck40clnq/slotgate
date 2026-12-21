package com.example.auth.adapter.system;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ApiKeyCommandsTest {

    @ParameterizedTest
    @ValueSource(strings = {
        "create-api-key --tenant 00000000-0000-0000-0000-0000000000aa --environment sandbox",
        "revoke-api-key 00000000-0000-0000-0000-0000000000cf",
        "--spring.profiles.active=local create-api-key --tenant 00000000-0000-0000-0000-0000000000aa --environment live"
    })
    void findsACommandAfterAnySpringOptions(String commandLine) {
        boolean command = ApiKeyCommands.isCommand(commandLine.split(" "));

        assertThat(command).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "--spring.profiles.active=local", "create-api-keys", "--create-api-key=true"})
    void findsNoCommandInOtherArguments(String commandLine) {
        boolean command = ApiKeyCommands.isCommand(commandLine.split(" "));

        assertThat(command).isFalse();
    }
}
