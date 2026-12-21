package com.example.seatinventory.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import lombok.RequiredArgsConstructor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.example.seatinventory.support.PostgresIntegrationTest;

@RequiredArgsConstructor
class GlobalExceptionHandlerIT extends PostgresIntegrationTest {

    private final TestRestTemplate rest;

    @Test
    void answersAPathThatNoOperationServesAsNotFound() {
        ResponseEntity<ErrorResponse> response =
            rest.getForEntity("/api/v1/seat-inventory/no-such-resource", ErrorResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody().code()).isEqualTo("RESOURCE_NOT_FOUND");
    }

    @Test
    void answersAMethodThatThePathDoesNotServeWithTheMethodsItServes() {
        ResponseEntity<ErrorResponse> response = rest.exchange(
            "/api/v1/seat-inventory/sections", HttpMethod.DELETE, HttpEntity.EMPTY, ErrorResponse.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
        assertThat(response.getHeaders().getAllow()).containsExactlyInAnyOrder(HttpMethod.GET, HttpMethod.POST);
        assertThat(response.getBody().code()).isEqualTo("METHOD_NOT_ALLOWED");
    }
}
