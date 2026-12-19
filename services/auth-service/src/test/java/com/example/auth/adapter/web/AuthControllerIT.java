package com.example.auth.adapter.web;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.example.auth.common.error.ErrorResponse;
import com.example.auth.support.PostgresIntegrationTest;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@RequiredArgsConstructor
class AuthControllerIT extends PostgresIntegrationTest {

    private static final String REQUEST_ID_HEADER = "X-Request-Id";
    private static final String REQUEST_ID = "0d3f7a52-1c84-4b6e-8f19-2a7c5e9d4b30";

    private final TestRestTemplate rest;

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
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(REQUEST_ID_HEADER, REQUEST_ID);

        ResponseEntity<ErrorResponse> response =
            rest.postForEntity(path, new HttpEntity<>(body, headers), ErrorResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody())
            .isEqualTo(new ErrorResponse("INVALID_REQUEST", "Invalid request", REQUEST_ID));
    }
}
