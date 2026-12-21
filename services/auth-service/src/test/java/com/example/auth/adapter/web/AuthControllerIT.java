package com.example.auth.adapter.web;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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
import org.springframework.test.context.ActiveProfiles;

import com.example.auth.application.port.out.AuthUserRepositoryPort;
import com.example.auth.common.error.ErrorResponse;
import com.example.auth.support.AuthUserFixtures;
import com.example.auth.support.PostgresIntegrationTest;

// Registration and sign-in by password are open in the local profile only.
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
@ExtendWith(OutputCaptureExtension.class)
@RequiredArgsConstructor
class AuthControllerIT extends PostgresIntegrationTest {

    private static final String REQUEST_ID_HEADER = "X-Request-Id";
    private static final String REQUEST_ID = "0d3f7a52-1c84-4b6e-8f19-2a7c5e9d4b30";

    private final TestRestTemplate rest;
    private final AuthUserRepositoryPort users;

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
        /api/v1/auth/register | {}
        /api/v1/auth/register | {"password": "simulated-password"}
        /api/v1/auth/register | {"email": "student@example.test"}
        /api/v1/auth/login    | {}
        /api/v1/auth/login    | {"password": "simulated-password"}
        /api/v1/auth/login    | {"email": "student@example.test"}
        """)
    void answersAMissingEmailOrPasswordAsAnInvalidRequest(String path, String body) {
        assertInvalidRequest(post(path, body));
    }

    // An empty column sends no body at all.
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
        /api/v1/auth/register |
        /api/v1/auth/register | null
        /api/v1/auth/register | {"email":
        /api/v1/auth/login    |
        /api/v1/auth/login    | null
        /api/v1/auth/login    | {"email":
        """)
    void answersAMissingOrUnreadableBodyAsAnInvalidRequest(String path, String body) {
        assertInvalidRequest(post(path, body));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/auth/register", "/api/v1/auth/login"})
    void logsNoPasswordFromAnUnreadableBody(String path, CapturedOutput output) {
        post(path, "{\"password\": unquotedPassword}");

        assertThat(output).contains(REQUEST_ID).doesNotContain("unquotedPassword");
    }

    @Test
    void logsATakenEmailAsAWarningWithoutTheEmail(CapturedOutput output) {
        String email = "already.registered@example.test";
        users.save(AuthUserFixtures.user("00000000-0000-0000-0000-0000000000c1", email));

        post("/api/v1/auth/register", "{\"email\": \"" + email + "\", \"password\": \"simulated-password\"}");

        assertThat(output.getOut().lines().filter(line -> line.contains("USER_ALREADY_EXISTS")))
            .singleElement().asString()
            .contains("\"level\":\"WARN\"", REQUEST_ID);
        assertThat(output).doesNotContain(email);
    }

    private ResponseEntity<ErrorResponse> post(String path, String body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(REQUEST_ID_HEADER, REQUEST_ID);
        return rest.postForEntity(path, new HttpEntity<>(body, headers), ErrorResponse.class);
    }

    private static void assertInvalidRequest(ResponseEntity<ErrorResponse> response) {
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody())
            .isEqualTo(new ErrorResponse("INVALID_REQUEST", "Invalid request", REQUEST_ID));
    }
}
