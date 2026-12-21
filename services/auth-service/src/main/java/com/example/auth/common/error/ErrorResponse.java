package com.example.auth.common.error;

import org.slf4j.MDC;

import com.example.auth.common.exception.BaseException;

public record ErrorResponse(
    String code,
    String message,
    String traceId
) {
    public static ErrorResponse from(BaseException exception) {
        var errorCode = exception.getErrorCode();
        return new ErrorResponse(
            errorCode.code(),
            errorCode.message(),
            MDC.get("traceId")
        );
    }

    public static ErrorResponse invalidRequest() {
        return new ErrorResponse(
            "INVALID_REQUEST",
            "Invalid request",
            MDC.get("traceId")
        );
    }

    public static ErrorResponse resourceNotFound() {
        return new ErrorResponse(
            "RESOURCE_NOT_FOUND",
            "No operation serves this path",
            MDC.get("traceId")
        );
    }

    public static ErrorResponse serviceUnavailable() {
        return new ErrorResponse(
            "SERVICE_UNAVAILABLE",
            "Service temporarily unavailable",
            MDC.get("traceId")
        );
    }

    public static ErrorResponse gatewayRequired() {
        return new ErrorResponse(
            "GATEWAY_REQUIRED",
            "Send this request through the gateway",
            MDC.get("traceId")
        );
    }

    public static ErrorResponse internal() {
        return new ErrorResponse(
            "INTERNAL_ERROR",
            "Internal error",
            MDC.get("traceId")
        );
    }
}
