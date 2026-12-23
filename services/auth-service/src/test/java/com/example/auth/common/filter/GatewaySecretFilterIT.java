package com.example.auth.common.filter;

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
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.example.auth.common.error.ErrorResponse;
import com.example.auth.support.PostgresIntegrationTest;

@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ExtendWith(OutputCaptureExtension.class)
@RequiredArgsConstructor
class GatewaySecretFilterIT extends PostgresIntegrationTest {

    private static final String REQUEST_ID = "5b0e4c1a-8f2d-4e7b-9a3c-6d1f0e2b4a8d";
    private static final String WRONG_SECRET = "a-secret-that-the-gateway-never-had";

    // Not the TestRestTemplate of the context, which adds the secret to every request.
    private final TestRestTemplate stranger = new TestRestTemplate();

    @LocalServerPort
    private int port;

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
        "POST, /api/v1/auth/register",
        "POST, /api/v1/auth/login",
        "GET,  /actuator/metrics",
        "POST, /oauth2/jwks",
        "GET,  /oauth2/jwks/",
        "GET,  /unknown"
    })
    void refusesRequestWithoutTheSecret(HttpMethod method, String path) {
        ResponseEntity<ErrorResponse> response = call(method, path, new HttpHeaders());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getBody()).isEqualTo(
            new ErrorResponse("GATEWAY_REQUIRED", "Send this request through the gateway", REQUEST_ID));
    }

    @Test
    void refusesWrongSecretAndLogsThePathButNotTheValue(CapturedOutput output) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(GatewaySecretFilter.HEADER, WRONG_SECRET);

        ResponseEntity<ErrorResponse> response = call(HttpMethod.POST, "/api/v1/auth/login", headers);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(output.getAll())
            .contains("Refused request that skipped the gateway", "path=/api/v1/auth/login", REQUEST_ID)
            .doesNotContain(WRONG_SECRET);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator/health", "/oauth2/jwks"})
    void servesHealthAndKeySetWithoutTheSecret(String path) {
        ResponseEntity<String> response = stranger.getForEntity(urlOf(path), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    // A HEAD answer has no body, so only its status tells what the filter did.
    @ParameterizedTest(name = "HEAD {0}")
    @CsvSource({
        "/actuator/health, OK",
        "/oauth2/jwks,     FORBIDDEN"
    })
    void opensOnlyHealthToHeadRequestWithoutTheSecret(String path, HttpStatus status) {
        ResponseEntity<Void> response = stranger.exchange(urlOf(path), HttpMethod.HEAD, HttpEntity.EMPTY, Void.class);

        assertThat(response.getStatusCode()).isEqualTo(status);
    }

    private ResponseEntity<ErrorResponse> call(HttpMethod method, String path, HttpHeaders headers) {
        headers.set("X-Request-Id", REQUEST_ID);
        return stranger.exchange(urlOf(path), method, new HttpEntity<>(headers), ErrorResponse.class);
    }

    private String urlOf(String path) {
        return "http://localhost:" + port + path;
    }
}
