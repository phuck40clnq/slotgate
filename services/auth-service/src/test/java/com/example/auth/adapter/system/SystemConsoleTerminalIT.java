package com.example.auth.adapter.system;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.List;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.AuthServiceProcess;
import com.example.auth.support.PostgresIntegrationTest;

// Runs create-api-key with output redirected to a file, as a job on a hosting platform would.
@RequiredArgsConstructor
class SystemConsoleTerminalIT extends PostgresIntegrationTest {

    private static final List<String> CREATE_SANDBOX_KEY = List.of("create-api-key", "--tenant",
        ApiKeyFixtures.TENANT_ID.toString(), "--environment", "sandbox");

    private final Environment environment;
    private final JdbcTemplate jdbc;

    // Fails on a Java whose default console provider gives a console for redirected output, as JAVA-44 warns.
    @Test
    void refusesRedirectedOutputBecauseJava21GivesNoConsole(@TempDir Path folder) throws Exception {
        int keysBefore = countKeys();

        AuthServiceProcess.Run run = AuthServiceProcess.withRedirectedOutput(environment, folder, List.of(),
            CREATE_SANDBOX_KEY);

        assertThat(run.exitCode()).isEqualTo(ApiKeyCommands.EXIT_FAILED);
        assertThat(run.output()).contains("System.console() is null").doesNotContain("sg_sandbox_");
        assertThat(countKeys()).isEqualTo(keysBefore);
    }

    @Test
    void refusesRedirectedOutputWhenAnotherConsoleProviderIsSet(@TempDir Path folder) throws Exception {
        int keysBefore = countKeys();

        AuthServiceProcess.Run run = AuthServiceProcess.withRedirectedOutput(environment, folder,
            List.of("-Djdk.console=jdk.internal.le"), CREATE_SANDBOX_KEY);

        assertThat(run.exitCode()).isEqualTo(ApiKeyCommands.EXIT_FAILED);
        assertThat(run.output()).contains("jdk.console is set to jdk.internal.le").doesNotContain("sg_sandbox_");
        assertThat(countKeys()).isEqualTo(keysBefore);
    }

    private int countKeys() {
        return jdbc.queryForObject("SELECT count(*) FROM api_keys", Integer.class);
    }
}
