package com.example.auth.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void answersAnIllegalArgumentAsAnInvalidRequest() {
        ResponseEntity<?> response = handler.handleBadRequest(new IllegalArgumentException("unreadable input"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody())
            .isInstanceOfSatisfying(ErrorResponse.class, body -> assertThat(body.code()).isEqualTo("INVALID_REQUEST"));
    }

    @Test
    void answersAnUnexpectedFailureAsAnInternalError() {
        ResponseEntity<ErrorResponse> response = handler.handleUnknown(new IllegalStateException("unexpected"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody().code()).isEqualTo("INTERNAL_ERROR");
    }
}
