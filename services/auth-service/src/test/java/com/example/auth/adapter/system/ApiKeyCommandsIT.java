package com.example.auth.adapter.system;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;

// The test JVM writes to a pipe, so the real terminal is absent here; ApiKeyCommandsInTerminalIT covers creation.
@ExtendWith(OutputCaptureExtension.class)
@RequiredArgsConstructor
class ApiKeyCommandsIT extends PostgresIntegrationTest {

    private static final String UNKNOWN_ID = "00000000-0000-0000-0000-0000000000cf";

    private final ApiKeyCommands commands;
    private final ApiKeyRepositoryPort apiKeys;
    private final JdbcTemplate jdbc;

    @Test
    void refusesWithoutTerminalAndStoresNoKey(CapturedOutput output) {
        int keysBefore = countKeys();

        int exitCode = commands.execute(new String[] {
            "create-api-key", "--tenant", ApiKeyFixtures.TENANT_ID.toString(), "--environment", "sandbox"
        });

        assertThat(exitCode).isEqualTo(ApiKeyCommands.EXIT_FAILED);
        assertThat(countKeys()).isEqualTo(keysBefore);
        assertThat(output.getAll()).contains("API key not created", "System.console() is null");
    }

    @Test
    void revokesTheKeyWithTheGivenId() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey("00000000-0000-0000-0000-0000000000c1", 'c');
        apiKeys.save(apiKey);

        int exitCode = commands.execute(new String[] {"revoke-api-key", apiKey.getId().toString()});

        assertThat(exitCode).isEqualTo(ApiKeyCommands.EXIT_SUCCEEDED);
        assertThat(apiKeys.findByHash(apiKey.getKeyHash())).get()
            .extracting(ApiKey::getState)
            .isInstanceOf(ApiKeyState.Revoked.class);
    }

    @Test
    void failsWithItsErrorCodeForAnUnknownKeyId(CapturedOutput output) {
        int exitCode = commands.execute(new String[] {"revoke-api-key", UNKNOWN_ID});

        assertThat(exitCode).isEqualTo(ApiKeyCommands.EXIT_FAILED);
        assertThat(output.getAll()).contains("API_KEY_NOT_FOUND");
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "create-api-key",
        "create-api-key --environment sandbox",
        "create-api-key --tenant not-a-uuid --environment sandbox",
        "create-api-key --tenant 00000000-0000-0000-0000-0000000000aa --environment",
        "create-api-key --tenant 00000000-0000-0000-0000-0000000000aa --environment test",
        "create-api-key --tenant 00000000-0000-0000-0000-0000000000aa --environment SANDBOX",
        "create-api-key --environment sandbox --environment live",
        "create-api-key sandbox",
        "revoke-api-key",
        "revoke-api-key not-a-uuid",
        "revoke-api-key 00000000-0000-0000-0000-0000000000cf extra"
    })
    void rejectsMalformedArgumentsAndStoresNoKey(String commandLine) {
        int keysBefore = countKeys();

        int exitCode = commands.execute(commandLine.split(" "));

        assertThat(exitCode).isEqualTo(ApiKeyCommands.EXIT_USAGE);
        assertThat(countKeys()).isEqualTo(keysBefore);
    }

    @Test
    void leavesMalformedArgumentsOutOfTheLog(CapturedOutput output) {
        commands.execute(new String[] {"revoke-api-key", ApiKeyFixtures.SANDBOX_KEY});

        assertThat(output.getAll())
            .contains("Usage: ")
            .doesNotContain(ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART);
    }

    private int countKeys() {
        return jdbc.queryForObject("SELECT count(*) FROM api_keys", Integer.class);
    }
}
