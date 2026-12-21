package com.example.auth.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.example.auth.application.dto.command.IssueStudentTicketCommand;
import com.example.auth.application.dto.result.StudentTicketResult;
import com.example.auth.common.error.AuthBusinessErrorCode;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.InMemoryApiKeys;

class IssueStudentTicketServiceTest {

    private static final UUID TICKET_ID = UUID.fromString("00000000-0000-0000-0000-000000000111");
    private static final UUID STUDENT_ID = UUID.fromString("00000000-0000-0000-0000-000000000112");
    private static final UUID KEY_ID = UUID.fromString("00000000-0000-0000-0000-000000000113");
    private static final Instant NOW = ApiKeyFixtures.REVOKED_AT.plusSeconds(3600);
    private static final ApiKey ACTIVE_KEY = ApiKey.issue(KEY_ID, ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX),
        ApiKeyFixtures.SANDBOX_KEY, ApiKeyFixtures.CREATED_AT);

    private final InMemoryApiKeys apiKeys = new InMemoryApiKeys();
    // Writes the parts of the ticket that a signature would cover, so that a test can read them.
    private final IssueStudentTicketService service = new IssueStudentTicketService(apiKeys, () -> TICKET_ID,
        ticket -> String.join(" ", ticket.id().toString(), ticket.studentId().toString(),
            ticket.apiKey().getId().toString(), ticket.issuedAt().toString()),
        Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void issuesATicketForTheStudentOnTheWordOfTheKey() {
        apiKeys.save(ACTIVE_KEY);

        StudentTicketResult result =
            service.issue(new IssueStudentTicketCommand(ApiKeyFixtures.SANDBOX_KEY, STUDENT_ID));

        assertThat(result.ticket()).isEqualTo(String.join(" ", TICKET_ID.toString(), STUDENT_ID.toString(),
            KEY_ID.toString(), NOW.toString()));
        assertThat(result.expiresAt()).isEqualTo(NOW.plusSeconds(900));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "sg_sandbox_", "sg_sandbox_Ab3xYz0123456789abcdefghijklmnopqrstuvwxyz0"})
    void refusesAKeyThatWasNeverCreated(String presentedKey) {
        apiKeys.save(ACTIVE_KEY);

        assertRefused(presentedKey, AuthBusinessErrorCode.API_KEY_INVALID);
    }

    @Test
    void refusesARevokedKey() {
        apiKeys.save(ACTIVE_KEY.revoke(ApiKeyFixtures.REVOKED_AT));

        assertRefused(ApiKeyFixtures.SANDBOX_KEY, AuthBusinessErrorCode.API_KEY_REVOKED);
    }

    @Test
    void leavesTheKeyAndTheTicketOutOfTheirTexts() {
        IssueStudentTicketCommand command = new IssueStudentTicketCommand(ApiKeyFixtures.SANDBOX_KEY, STUDENT_ID);
        StudentTicketResult result = new StudentTicketResult("header.claims.signature", NOW);

        assertThat(command.toString()).doesNotContain(ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART);
        assertThat(result.toString()).doesNotContain("signature");
    }

    private void assertRefused(String presentedKey, AuthBusinessErrorCode errorCode) {
        IssueStudentTicketCommand command = new IssueStudentTicketCommand(presentedKey, STUDENT_ID);

        assertThatThrownBy(() -> service.issue(command))
            .isInstanceOfSatisfying(BusinessException.class,
                exception -> assertThat(exception.getErrorCode()).isEqualTo(errorCode));
    }
}
