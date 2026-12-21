package com.example.auth.common.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.example.auth.common.exception.BaseException;
import com.example.auth.common.exception.BusinessException;
import com.example.auth.common.exception.InfrastructureException;

import lombok.extern.slf4j.Slf4j;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {
    
    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ErrorResponse> handleBusiness(BusinessException ex) {
        log.warn(
            "Business error [{}] detail={}",
            ex.getErrorCode(),
            ex.getParams()
        );
        return ResponseEntity
            .status(statusOf(ex.getErrorCode()))
            .body(ErrorResponse.from(ex));
    }

    @ExceptionHandler(InfrastructureException.class)
    ResponseEntity<ErrorResponse> handleInfra(InfrastructureException ex) {
        log.error(
            "Infra error [{}] detail={}",
            ex.getErrorCode(),
            ex.getParams(),
            ex
        );
        return ResponseEntity
            .status(HttpStatus.SERVICE_UNAVAILABLE)
            .body(ErrorResponse.serviceUnavailable());
    }

    @ExceptionHandler({
        NullPointerException.class,
        IllegalArgumentException.class
    })
    ResponseEntity<?> handleBadRequest(Exception ex) {
        log.error("Bad request", ex);
        return ResponseEntity
            .badRequest()
            .body(ErrorResponse.invalidRequest());
    }

    // The message of the exception quotes the part of the body that is no JSON, which may be a password (CODE-32).
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentNotValidException.class})
    ResponseEntity<ErrorResponse> handleUnreadableBody() {
        log.warn("Invalid request: the body is missing or is not the expected JSON");
        return ResponseEntity
            .badRequest()
            .body(ErrorResponse.invalidRequest());
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorResponse> handleUnknown(Exception ex) {
        if (ex instanceof BaseException baseException) {
            log.warn("Unhandled exception from base: ", baseException);
        }

        log.error("Unhandled", ex);
        return ResponseEntity
            .status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(ErrorResponse.internal());
    }

    private static HttpStatus statusOf(ErrorCode errorCode) {
        boolean unknownCaller = errorCode == AuthBusinessErrorCode.API_KEY_INVALID
            || errorCode == AuthBusinessErrorCode.API_KEY_REVOKED;
        return unknownCaller ? HttpStatus.UNAUTHORIZED : HttpStatus.BAD_REQUEST;
    }

}
