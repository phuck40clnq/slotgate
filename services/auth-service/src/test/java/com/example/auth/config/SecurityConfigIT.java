package com.example.auth.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.userdetails.UserDetailsService;

import com.example.auth.common.error.ErrorResponse;
import com.example.auth.support.PostgresIntegrationTest;

// The test profile stands for any profile but local, so registration and sign-in by password are closed here.
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@RequiredArgsConstructor
class SecurityConfigIT extends PostgresIntegrationTest {

    private static final String REQUEST_ID_HEADER = "X-Request-Id";
    private static final String REQUEST_ID = "5b0e4c1a-8f2d-4e7b-9a3c-6d1f0e2b4a8c";

    private final TestRestTemplate rest;
    private final ApplicationContext context;

    @ParameterizedTest
    @ValueSource(strings = {"/oauth2/jwks", "/actuator/health"})
    void servesOpenReads(String path) {
        ResponseEntity<String> response = rest.getForEntity(path, String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void servesHealthToHeadRequest() {
        ResponseEntity<Void> response =
            rest.exchange("/actuator/health", HttpMethod.HEAD, HttpEntity.EMPTY, Void.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void letsTicketRequestsReachTheController() {
        // The controller rejects the empty body, which the security chain would have denied first.
        ResponseEntity<String> response = rest.postForEntity("/api/v1/auth/student-tickets", Map.of(), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @ParameterizedTest
    @CsvSource({
        "GET,  /actuator/metrics",
        "POST, /api/v1/auth/register",
        "POST, /api/v1/auth/login",
        "GET,  /api/v1/auth/login",
        "POST, /api/v1/auth/login/",
        "POST, /api/v1/auth/unknown",
        "POST, /oauth2/jwks",
        "POST, /logout"
    })
    void answersEveryOtherPathAsNotFound(HttpMethod method, String path) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(REQUEST_ID_HEADER, REQUEST_ID);

        ResponseEntity<ErrorResponse> response =
            rest.exchange(path, method, new HttpEntity<>(headers), ErrorResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody())
            .isEqualTo(new ErrorResponse("RESOURCE_NOT_FOUND", "No operation serves this path", REQUEST_ID));
        assertThat(response.getHeaders().getFirst(REQUEST_ID_HEADER)).isEqualTo(REQUEST_ID);
    }

    @Test
    void createsNoDefaultUser() {
        assertThat(context.getBeansOfType(UserDetailsService.class)).isEmpty();
    }
}
