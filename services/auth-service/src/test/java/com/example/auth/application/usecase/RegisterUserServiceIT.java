package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Optional;
import java.util.stream.Collectors;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import com.example.auth.application.dto.command.RegisterUserCommand;
import com.example.auth.application.port.out.AuthUserRepositoryPort;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.model.AuthUser;
import com.example.auth.support.AuthUserFixtures;
import com.example.auth.support.PostgresIntegrationTest;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

@ExtendWith(OutputCaptureExtension.class)
@RequiredArgsConstructor
class RegisterUserServiceIT extends PostgresIntegrationTest {

    private static final String EMAIL = "taken.in.between@example.test";

    private final AuthUserRepositoryPort users;

    @Test
    void logsTheBrokenConstraintWithoutTheEmailWhenTheDatabaseFindsItTaken(CapturedOutput output) {
        users.save(AuthUserFixtures.user("00000000-0000-0000-0000-0000000000d1", EMAIL));
        RegisterUserService service = new RegisterUserService(new UsersNotFoundYet(users),
            password -> "hashed:" + password, event -> { }, subject -> "unused-token");

        assertThatThrownBy(() -> service.register(new RegisterUserCommand(EMAIL, AuthUserFixtures.PASSWORD)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.USER_ALREADY_EXISTS);

        assertThat(logOfTheService(output)).contains("auth_users_email_is_unique").doesNotContain(EMAIL);
    }

    // On Linux the PostgreSQL server of the test logs to the same output, from a thread of its own. Its line on the
    // constraint names the email, and comes before or after the assertion.
    private static String logOfTheService(CapturedOutput output) {
        return output.getAll().lines()
            .filter(line -> !line.contains(EmbeddedPostgres.class.getName()))
            .collect(Collectors.joining("\n"));
    }

    // Finds no user, as a lookup does just before another request saves the same email.
    private record UsersNotFoundYet(AuthUserRepositoryPort database) implements AuthUserRepositoryPort {

        @Override
        public void save(AuthUser user) {
            database.save(user);
        }

        @Override
        public Optional<AuthUser> findByEmail(String email) {
            return Optional.empty();
        }
    }
}
