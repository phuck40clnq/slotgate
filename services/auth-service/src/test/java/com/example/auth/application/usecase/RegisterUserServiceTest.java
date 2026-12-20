package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.params.provider.Arguments.arguments;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import com.example.auth.application.dto.command.RegisterUserCommand;
import com.example.auth.application.dto.result.RegisterUserResult;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.error.AuthInfrasErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.common.exception.InfrastructureException;
import com.example.auth.domain.event.base.DomainEvent;
import com.example.auth.domain.event.user.UserRegisteredEvent;
import com.example.auth.domain.model.AuthUser;
import com.example.auth.support.AuthUserFixtures;
import com.example.auth.support.InMemoryAuthUsers;

class RegisterUserServiceTest {

    private static final String EMAIL = "new.student@example.test";
    private static final String TAKEN_ID = "00000000-0000-0000-0000-0000000000b1";
    private static final RegisterUserCommand REGISTRATION = new RegisterUserCommand(EMAIL, AuthUserFixtures.PASSWORD);

    private final InMemoryAuthUsers users = new InMemoryAuthUsers();
    private final List<DomainEvent> published = new ArrayList<>();
    private final RegisterUserService service = new RegisterUserService(users, password -> "hashed:" + password,
        published::add, subject -> "token-for-" + subject.userId());

    @Test
    void savesTheUserWithTheHashOfThePassword() {
        service.register(REGISTRATION);

        assertThat(users.findByEmail(EMAIL)).get()
            .extracting(AuthUser::getPasswordHash)
            .isEqualTo("hashed:" + AuthUserFixtures.PASSWORD);
    }

    @Test
    void returnsAnAccessTokenForTheNewUser() {
        RegisterUserResult result = service.register(REGISTRATION);

        assertThat(result.token()).isEqualTo("token-for-" + users.findByEmail(EMAIL).orElseThrow().getId());
    }

    @Test
    void publishesThatTheNewUserRegistered() {
        service.register(REGISTRATION);

        assertThat(published).singleElement()
            .isInstanceOfSatisfying(UserRegisteredEvent.class, event -> {
                assertThat(event.getUserId()).isEqualTo(users.findByEmail(EMAIL).orElseThrow().getId());
                assertThat(event.getEmail()).isEqualTo(EMAIL);
            });
    }

    @Test
    void rejectsAnEmailThatIsAlreadyRegistered() {
        users.save(AuthUserFixtures.user(TAKEN_ID, EMAIL));

        assertThatThrownBy(() -> service.register(REGISTRATION))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.USER_ALREADY_EXISTS)
            .hasFieldOrPropertyWithValue("params", Map.of("email", EMAIL));
    }

    @Test
    void rejectsAnEmailThatTheDatabaseFindsTakenOnSave() {
        users.failSavesWith(AuthInfrasErrorCode.DATABASE_CONSTRAINT_VIOLATION);

        assertThatThrownBy(() -> service.register(REGISTRATION))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.USER_ALREADY_EXISTS);
    }

    @Test
    void passesOnAnyOtherDatabaseFailure() {
        users.failSavesWith(AuthInfrasErrorCode.DATABASE_UNAVAILABLE);

        assertThatThrownBy(() -> service.register(REGISTRATION))
            .isInstanceOf(InfrastructureException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthInfrasErrorCode.DATABASE_UNAVAILABLE);
    }

    @Test
    void rejectsAMissingCommand() {
        assertThatThrownBy(() -> service.register(null))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_REGISTER_COMMAND);
    }

    @ParameterizedTest
    @MethodSource("blankEmailOrPassword")
    void rejectsABlankEmailOrPassword(String email, String password) {
        assertThatThrownBy(() -> service.register(new RegisterUserCommand(email, password)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("errorCode", AuthBusinessErrorCode.INVALID_REGISTER_COMMAND);
    }

    static Stream<Arguments> blankEmailOrPassword() {
        return Stream.of(
            arguments("", AuthUserFixtures.PASSWORD),
            arguments("   ", AuthUserFixtures.PASSWORD),
            arguments(EMAIL, ""),
            arguments(EMAIL, "   "));
    }
}
