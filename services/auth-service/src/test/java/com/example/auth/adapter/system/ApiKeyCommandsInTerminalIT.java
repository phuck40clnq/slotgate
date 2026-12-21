package com.example.auth.adapter.system;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.env.Environment;

import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyState;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.AuthServiceProcess;
import com.example.auth.support.PostgresIntegrationTest;

// Runs create-api-key in a pseudo-terminal, where System.console() gives the real console of the JDK.
@RequiredArgsConstructor
class ApiKeyCommandsInTerminalIT extends PostgresIntegrationTest {

    private static final List<String> CREATE_SANDBOX_KEY = List.of("create-api-key", "--tenant",
        ApiKeyFixtures.TENANT_ID.toString(), "--environment", "sandbox");
    private static final String SANDBOX_KEY_FORMAT = "sg_sandbox_[A-Za-z0-9_-]{43}";
    private static final String LOG_FILE = "logs/auth-service.jsonl";

    private final Environment environment;
    private final ApiKeyRepositoryPort apiKeys;

    @Test
    void printsTheNewKeyAndNothingElseToTheTerminal(@TempDir Path folder) throws Exception {
        AuthServiceProcess.Run run = AuthServiceProcess.inTerminal(environment, folder, CREATE_SANDBOX_KEY);

        assertThat(run.exitCode()).isEqualTo(ApiKeyCommands.EXIT_SUCCEEDED);
        assertThat(run.printedLines()).singleElement().asString().matches(SANDBOX_KEY_FORMAT);
    }

    @Test
    void storesTheHashOfThePrintedKeyAsAnActiveKey(@TempDir Path folder) throws Exception {
        AuthServiceProcess.Run run = AuthServiceProcess.inTerminal(environment, folder, CREATE_SANDBOX_KEY);

        assertThat(apiKeys.findByHash(ApiKey.hashOf(run.printedLines().getFirst()))).get()
            .returns(ApiKeyFixtures.TENANT_ID, apiKey -> apiKey.getGrant().tenantId())
            .returns(new ApiKeyState.Active(), ApiKey::getState);
    }

    @Test
    void keepsTheSecretPartOfTheKeyOutOfTheConsoleLogAndTheLogFile(@TempDir Path folder) throws Exception {
        AuthServiceProcess.Run run = AuthServiceProcess.inTerminal(environment, folder, CREATE_SANDBOX_KEY);

        String secretPart = run.printedLines().getFirst().substring(ApiKeyFixtures.SANDBOX_KEY_PREFIX.length());
        assertThat(String.join("\n", run.logLines())).contains("API key created").doesNotContain(secretPart);
        assertThat(Files.readString(folder.resolve(LOG_FILE))).contains("API key created").doesNotContain(secretPart);
    }
}
