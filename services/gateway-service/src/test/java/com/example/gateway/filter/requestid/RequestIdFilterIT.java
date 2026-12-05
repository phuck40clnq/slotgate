package com.example.gateway.filter.requestid;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.example.gateway.common.constants.HeaderConstants;
import com.example.gateway.error.ErrorResponse;
import com.example.gateway.support.DownstreamEcho;

// These requests send no token, so the decoder never fetches this key set.
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = "OAUTH_JWK_SET_URI=http://localhost/unused-jwks"
)
@RequiredArgsConstructor
class RequestIdFilterIT {

    private static final String CLIENT_REQUEST_ID = "client-request-1";

    private static final DownstreamEcho DOWNSTREAM = DownstreamEcho.start(HeaderConstants.X_REQUEST_ID);
    private static final String STOPPED_SERVICE_URL = urlOfStoppedService();

    private final TestRestTemplate rest;

    @DynamicPropertySource
    static void routeServices(DynamicPropertyRegistry registry) {
        registry.add("spring.cloud.discovery.client.simple.instances.test-service[0].uri", DOWNSTREAM::url);
        registry.add("spring.cloud.discovery.client.simple.instances.auth-service[0].uri", () -> STOPPED_SERVICE_URL);
    }

    @AfterAll
    static void stopDownstream() {
        DOWNSTREAM.stop();
    }

    @Test
    void passesRequestIdThatClientSendsToServiceAndBack() {
        ResponseEntity<String> forwarded = get("/api/test/echo", withRequestId(CLIENT_REQUEST_ID), String.class);

        assertThat(forwarded.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(forwarded.getBody()).isEqualTo(CLIENT_REQUEST_ID);
        assertThat(requestIdOf(forwarded)).isEqualTo(CLIENT_REQUEST_ID);
    }

    @Test
    void givesNewRequestIdToServiceAndClientWhenClientSendsNone() {
        ResponseEntity<String> forwarded = get("/api/test/echo", new HttpHeaders(), String.class);

        assertThat(forwarded.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(UUID.fromString(requestIdOf(forwarded))).isNotNull();
        assertThat(forwarded.getBody()).isEqualTo(requestIdOf(forwarded));
    }

    @Test
    void namesRequestIdInErrorOfTokenCheck() {
        ResponseEntity<ErrorResponse> error =
            get("/api/seat-inventory/sections", new HttpHeaders(), ErrorResponse.class);

        assertThat(error.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(UUID.fromString(requestIdOf(error))).isNotNull();
        assertThat(error.getBody().traceId()).isEqualTo(requestIdOf(error));
    }

    @Test
    void namesRequestIdInErrorOfUnreachableService() {
        ResponseEntity<ErrorResponse> error =
            get("/api/auth/login", withRequestId(CLIENT_REQUEST_ID), ErrorResponse.class);

        assertThat(error.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        assertThat(error.getBody().traceId()).isEqualTo(CLIENT_REQUEST_ID);
        assertThat(requestIdOf(error)).isEqualTo(CLIENT_REQUEST_ID);
    }

    private <T> ResponseEntity<T> get(String path, HttpHeaders headers, Class<T> body) {
        return rest.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), body);
    }

    private static HttpHeaders withRequestId(String requestId) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HeaderConstants.X_REQUEST_ID, requestId);
        return headers;
    }

    private static String requestIdOf(ResponseEntity<?> response) {
        return response.getHeaders().getFirst(HeaderConstants.X_REQUEST_ID);
    }

    // The port of a stopped server refuses connections, so a request routed there fails inside the gateway.
    private static String urlOfStoppedService() {
        DownstreamEcho stopped = DownstreamEcho.start(HeaderConstants.X_REQUEST_ID);
        String url = stopped.url();
        stopped.stop();
        return url;
    }
}
