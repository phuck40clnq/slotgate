package com.example.auth.adapter.system;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ExitCodeGenerator;
import org.springframework.stereotype.Component;

import com.example.auth.application.dto.command.CreateApiKeyCommand;
import com.example.auth.application.dto.command.RevokeApiKeyCommand;
import com.example.auth.application.dto.result.CreateApiKeyResult;
import com.example.auth.application.dto.result.RevokeApiKeyResult;
import com.example.auth.application.port.in.CreateApiKeyUseCase;
import com.example.auth.application.port.in.RevokeApiKeyUseCase;
import com.example.auth.common.exception.BusinessException;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Runs {@code create-api-key --tenant <id> --environment sandbox|live} and {@code revoke-api-key <id>}, the commands
 * of ADR-0012, when the service starts with one of them as an argument.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ApiKeyCommands implements ApplicationRunner, ExitCodeGenerator {

    static final int EXIT_SUCCEEDED = 0;
    static final int EXIT_FAILED = 1;
    static final int EXIT_USAGE = 2;

    private static final String CREATE_API_KEY = "create-api-key";
    private static final String REVOKE_API_KEY = "revoke-api-key";
    private static final String TENANT_OPTION = "--tenant";
    private static final String ENVIRONMENT_OPTION = "--environment";
    private static final String USAGE =
        "Usage: create-api-key --tenant <id> --environment sandbox|live, or revoke-api-key <id>";
    private static final Pattern UUID_FORMAT =
        Pattern.compile("\\p{XDigit}{8}-\\p{XDigit}{4}-\\p{XDigit}{4}-\\p{XDigit}{4}-\\p{XDigit}{12}");

    private final CreateApiKeyUseCase createApiKey;
    private final RevokeApiKeyUseCase revokeApiKey;
    private final SystemConsoleTerminal terminal;

    private int exitCode = EXIT_SUCCEEDED;

    /**
     * Tells whether the arguments name a command, so the service starts without a web server and exits after it.
     */
    public static boolean isCommand(String[] arguments) {
        return !wordsFromCommand(arguments).isEmpty();
    }

    @Override
    public void run(ApplicationArguments arguments) {
        if (isCommand(arguments.getSourceArgs())) {
            exitCode = execute(arguments.getSourceArgs());
        }
    }

    @Override
    public int getExitCode() {
        return exitCode;
    }

    int execute(String[] arguments) {
        List<String> words = wordsFromCommand(arguments);
        List<String> commandArguments = words.subList(1, words.size());
        return CREATE_API_KEY.equals(words.getFirst()) ? create(commandArguments) : revoke(commandArguments);
    }

    private int create(List<String> commandArguments) {
        Optional<CreateApiKeyCommand> command = createCommandOf(commandArguments);
        if (command.isEmpty()) {
            return usage();
        }
        return switch (terminal.open()) {
            case TerminalAccess.Unavailable unavailable -> refuse(unavailable);
            case TerminalAccess.Available available -> createAndPrint(command.get(), available);
        };
    }

    private int refuse(TerminalAccess.Unavailable unavailable) {
        log.error("API key not created: output does not go to a terminal, because {}; run the command in an "
            + "interactive terminal", unavailable.reason());
        return EXIT_FAILED;
    }

    private int createAndPrint(CreateApiKeyCommand command, TerminalAccess.Available terminalAccess) {
        CreateApiKeyResult created = createApiKey.create(command);
        log.info("API key created, printed below once: id={}, tenantId={}, environment={}, keyPrefix={}", created.id(),
            created.tenantId(), created.environment(), created.keyPrefix());
        terminalAccess.writer().println(created.key());
        terminalAccess.writer().flush();
        return EXIT_SUCCEEDED;
    }

    private int revoke(List<String> commandArguments) {
        Optional<UUID> id = idOf(commandArguments);
        if (id.isEmpty()) {
            return usage();
        }
        try {
            RevokeApiKeyResult revoked = revokeApiKey.revoke(new RevokeApiKeyCommand(id.get()));
            log.info("API key revoked: id={}, keyPrefix={}, revokedAt={}", revoked.id(), revoked.keyPrefix(),
                revoked.revokedAt());
            return EXIT_SUCCEEDED;
        } catch (BusinessException exception) {
            log.error("API key not revoked: id={}, errorCode={}", id.get(), exception.getErrorCode());
            return EXIT_FAILED;
        }
    }

    // The arguments are never logged: a key pasted where an ID belongs would reach the log.
    private static int usage() {
        log.error(USAGE);
        return EXIT_USAGE;
    }

    private static Optional<CreateApiKeyCommand> createCommandOf(List<String> commandArguments) {
        if (commandArguments.size() != 4 || !TENANT_OPTION.equals(commandArguments.getFirst())
                || !ENVIRONMENT_OPTION.equals(commandArguments.get(2))) {
            return Optional.empty();
        }
        return idOf(commandArguments.subList(1, 2))
            .flatMap(tenantId -> CreateApiKeyCommand.forTenant(tenantId, commandArguments.get(3)));
    }

    private static Optional<UUID> idOf(List<String> commandArguments) {
        if (commandArguments.size() != 1 || !UUID_FORMAT.matcher(commandArguments.getFirst()).matches()) {
            return Optional.empty();
        }
        return Optional.of(UUID.fromString(commandArguments.getFirst()));
    }

    // Spring options such as --spring.profiles.active=local may come before the command, never after it.
    private static List<String> wordsFromCommand(String[] arguments) {
        List<String> all = List.of(arguments);
        for (int index = 0; index < all.size(); index++) {
            if (CREATE_API_KEY.equals(all.get(index)) || REVOKE_API_KEY.equals(all.get(index))) {
                return all.subList(index, all.size());
            }
        }
        return List.of();
    }
}
