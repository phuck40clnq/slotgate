package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.params.provider.Arguments.arguments;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import com.example.auth.application.dto.command.LoginUserCommand;
import com.example.auth.application.dto.result.LoginUserResult;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.event.base.DomainEvent;
import com.example.auth.domain.event.user.UserLoggedInEvent;
import com.example.auth.support.AuthUserFixtures;
import com.example.auth.support.InMemoryAuthUsers;

class LoginUserServiceTest {

    private static final String ID = "00000000-0000-0000-0000-0000000000b2";
    private static final String EMAIL = "student@example.test";
    private static final String UNKNOWN_EMAIL = "nobody@example.test";
    private static final String WRONG_PASSWORD = "wrong-password";

    private final InMemoryAuthUsers users = InMemoryAuthUsers.holding(AuthUserFixtures.user(ID, EMAIL));
    private final List<DomainEvent> published = new ArrayList<>();
    private final LoginUserService service = new LoginUserService(users,
        (password, passwordHash) -> AuthUserFixtures.PASSWORD.equals(password)
            && AuthUserFixtures.PASSWORD_HASH.equals(passwordHash),
        published::add, subject -> "token-for-" + subject.userId());

    @Test
    void returnsAnAccessTokenForTheUser() {
        LoginUserResult result = service.login(new LoginUserCommand(EMAIL, AuthUserFixtures.PASSWORD));

        assertThat(result.token()).isEqualTo("token-for-" + ID);
    }

    @Test
    void publishesThatTheUserLoggedIn() {
        service.login(new LoginUserCommand(EMAIL, AuthUserFixtures.PASSWORD));

        assertThat(published).singleElement()
            .isInstanceOfSatisfying(UserLoggedInEvent.class,
                event -> assertThat(event.getUserId()).isEqualTo(UUID.fromString(ID)));
    }

    @Test
    void rejectsAnEmailThatNoUserHas() {
        assertThatThrownBy(() -> service.login(new LoginUserCommand(UNKNOWN_EMAIL, AuthUserFixtures.PASSWORD)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_CREDENTIALS);
    }

    @Test
    void rejectsAPasswordThatDoesNotMatch() {
        assertThatThrownBy(() -> service.login(new LoginUserCommand(EMAIL, WRONG_PASSWORD)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_CREDENTIALS);
    }

    @Test
    void rejectsAMissingCommand() {
        assertThatThrownBy(() -> service.login(null))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_LOGIN_COMMAND);
    }

    @ParameterizedTest
    @MethodSource("blankEmailOrPassword")
    void rejectsABlankEmailOrPassword(String email, String password) {
        assertThatThrownBy(() -> service.login(new LoginUserCommand(email, password)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_LOGIN_COMMAND);
    }

    static Stream<Arguments> blankEmailOrPassword() {
        return Stream.of(
            arguments("", AuthUserFixtures.PASSWORD),
            arguments("   ", AuthUserFixtures.PASSWORD),
            arguments(EMAIL, ""),
            arguments(EMAIL, "   "));
    }
}
