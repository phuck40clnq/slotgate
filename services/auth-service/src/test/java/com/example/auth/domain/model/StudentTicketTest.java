package com.example.auth.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.example.auth.support.ApiKeyFixtures;

class StudentTicketTest {

    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-000000000101");
    private static final UUID STUDENT_ID = UUID.fromString("00000000-0000-0000-0000-000000000102");
    private static final String KEY_ID = "00000000-0000-0000-0000-000000000103";

    @Test
    void lastsFifteenMinutesFromTheWholeSecondOfItsIssue() {
        ApiKey apiKey = ApiKeyFixtures.sandboxKey(KEY_ID, 'a');

        StudentTicket ticket = new StudentTicket(ID, STUDENT_ID, apiKey, Instant.parse("2026-12-04T08:00:00.987654Z"));

        assertThat(ticket)
            .returns(Instant.parse("2026-12-04T08:00:00Z"), StudentTicket::issuedAt)
            .returns(Instant.parse("2026-12-04T08:15:00Z"), StudentTicket::expiresAt);
    }

    @Test
    void isNeverIssuedForARevokedKey() {
        ApiKey revokedKey = ApiKeyFixtures.revokedSandboxKey(KEY_ID, 'a');

        assertThatThrownBy(() -> new StudentTicket(ID, STUDENT_ID, revokedKey, ApiKeyFixtures.REVOKED_AT))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("active");
    }
}
