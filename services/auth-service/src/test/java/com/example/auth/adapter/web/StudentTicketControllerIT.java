package com.example.auth.adapter.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import com.example.auth.adapter.web.dto.StudentTicketResponse;
import com.example.auth.application.port.out.ApiKeyRepositoryPort;
import com.example.auth.common.error.ErrorResponse;
import com.example.auth.domain.model.ApiKey;
import com.example.auth.domain.model.ApiKeyEnvironment;
import com.example.auth.support.ApiKeyFixtures;
import com.example.auth.support.PostgresIntegrationTest;

// Logs at DEBUG, so that a key in any line would show.
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "logging.level.com.example=DEBUG")
@ExtendWith(OutputCaptureExtension.class)
@RequiredArgsConstructor
class StudentTicketControllerIT extends PostgresIntegrationTest {

    private static final String PATH = "/api/v1/auth/student-tickets";
    private static final String REQUEST_ID = "4d1f7a52-1c84-4b6e-8f19-2a7c5e9d4b31";
    private static final String STUDENT_ID = "7f1c2a4e-3b5d-4e6f-8a9b-0c1d2e3f4a5b";
    private static final String BODY = "{\"studentId\": \"" + STUDENT_ID + "\"}";
    private static final UUID KEY_ID = UUID.fromString("00000000-0000-0000-0000-000000000121");
    private static final UUID REVOKED_KEY_ID = UUID.fromString("00000000-0000-0000-0000-000000000122");
    private static final String REVOKED_KEY = "sg_live_" + ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART;

    private final TestRestTemplate rest;
    private final ApiKeyRepositoryPort apiKeys;
    private final Clock clock;

    @BeforeEach
    void keepOneActiveAndOneRevokedKey() {
        apiKeys.save(ApiKey.issue(KEY_ID, ApiKeyFixtures.grant(ApiKeyEnvironment.SANDBOX), ApiKeyFixtures.SANDBOX_KEY,
            ApiKeyFixtures.CREATED_AT));
        apiKeys.save(ApiKey.issue(REVOKED_KEY_ID, ApiKeyFixtures.grant(ApiKeyEnvironment.LIVE), REVOKED_KEY,
            ApiKeyFixtures.CREATED_AT).revoke(ApiKeyFixtures.REVOKED_AT));
    }

    @Test
    void issuesATicketThatTheKeySetVerifiesWithTheClaimsOfTheContract() {
        Instant before = clock.instant();

        StudentTicketResponse response =
            rest.postForObject(PATH, request(ApiKeyFixtures.SANDBOX_KEY, BODY), StudentTicketResponse.class);

        Jwt ticket = NimbusJwtDecoder.withJwkSetUri(rest.getRootUri() + "/oauth2/jwks").build()
            .decode(response.ticket());
        Instant issuedAt = ticket.getIssuedAt();
        assertThat(issuedAt).isBetween(before.minusSeconds(1), clock.instant());
        assertThat(ticket.getExpiresAt()).isEqualTo(issuedAt.plus(Duration.ofMinutes(15)))
            .isEqualTo(response.expiresAt());
        assertThat(ticket.getClaims())
            .containsOnlyKeys("iss", "sub", "aud", "scope", "azp", "tenant", "auth_time", "iat", "exp", "jti")
            .containsEntry("iss", "http://localhost/unused-jwks")
            .containsEntry("sub", STUDENT_ID)
            .containsEntry("aud", List.of("gateway"))
            .containsEntry("scope", "student")
            .containsEntry("azp", KEY_ID.toString())
            .containsEntry("tenant", ApiKeyFixtures.TENANT_ID.toString())
            .containsEntry("auth_time", issuedAt.getEpochSecond());
    }

    @Test
    void givesEveryCallATicketOfItsOwn() {
        HttpEntity<String> request = request(ApiKeyFixtures.SANDBOX_KEY, BODY);

        String first = rest.postForObject(PATH, request, StudentTicketResponse.class).ticket();
        String second = rest.postForObject(PATH, request, StudentTicketResponse.class).ticket();

        assertThat(second).isNotEqualTo(first);
    }

    @Test
    void keepsTheTicketOutOfEveryCache() {
        ResponseEntity<String> response =
            rest.postForEntity(PATH, request(ApiKeyFixtures.SANDBOX_KEY, BODY), String.class);

        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
    }

    @Test
    void refusesARequestWithoutAKey() {
        ResponseEntity<ErrorResponse> response = rest.postForEntity(PATH, request(null, BODY), ErrorResponse.class);

        assertError(response, HttpStatus.UNAUTHORIZED, "API_KEY_INVALID");
    }

    @Test
    void refusesARevokedKey() {
        ResponseEntity<ErrorResponse> response =
            rest.postForEntity(PATH, request(REVOKED_KEY, BODY), ErrorResponse.class);

        assertError(response, HttpStatus.UNAUTHORIZED, "API_KEY_REVOKED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"studentId\": null}", "{\"studentId\": \"24020001\"}", "{", "null"})
    void answersAMissingOrMalformedStudentIdAsAnInvalidRequest(String body) {
        ResponseEntity<ErrorResponse> response =
            rest.postForEntity(PATH, request(ApiKeyFixtures.SANDBOX_KEY, body), ErrorResponse.class);

        assertError(response, HttpStatus.BAD_REQUEST, "INVALID_REQUEST");
    }

    @ParameterizedTest
    @ValueSource(strings = {ApiKeyFixtures.SANDBOX_KEY, "unknown-" + ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART})
    void logsNoPresentedKey(String presentedKey, CapturedOutput output) {
        rest.postForEntity(PATH, request(presentedKey, BODY), String.class);

        assertThat(output).contains(REQUEST_ID).doesNotContain(ApiKeyFixtures.SANDBOX_KEY_RANDOM_PART);
    }

    private static HttpEntity<String> request(String apiKey, String body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Request-Id", REQUEST_ID);
        if (apiKey != null) {
            headers.set("X-Api-Key", apiKey);
        }
        return new HttpEntity<>(body, headers);
    }

    private static void assertError(ResponseEntity<ErrorResponse> response, HttpStatus status, String code) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).returns(code, ErrorResponse::code).returns(REQUEST_ID, ErrorResponse::traceId);
    }
}
