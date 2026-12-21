package com.example.seatinventory.common.error;

import java.net.SocketTimeoutException;
import java.sql.SQLException;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;

import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestTimeoutException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.util.DisconnectedClientHelper;

import com.example.seatinventory.common.exception.BusinessException;

import lombok.extern.slf4j.Slf4j;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    // SQLState class 08 is a lost or refused connection; 57P01 to 57P03 mean PostgreSQL is shutting down,
    // has crashed, or does not take connections yet.
    private static final String CONNECTION_EXCEPTION_CLASS = "08";
    private static final Set<String> SERVER_GONE_STATES = Set.of("57P01", "57P02", "57P03");

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ErrorResponse> handleBusiness(BusinessException exception) {
        log.warn("Business rule rejected the request: code={}, params={}",
            exception.getErrorCode(), exception.getParams());
        return answer(exception.getErrorCode().getStatus(), ErrorResponse.from(exception.getErrorCode()));
    }

    @ExceptionHandler({
        MethodArgumentNotValidException.class,
        MethodArgumentTypeMismatchException.class,
        MissingRequestHeaderException.class,
        HttpMessageNotReadableException.class
    })
    ResponseEntity<ErrorResponse> handleInvalidRequest(Exception exception) {
        log.warn("Invalid request: {}", exception.getMessage());
        return answer(HttpStatus.BAD_REQUEST, ErrorResponse.invalidRequest());
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ErrorResponse> handleUnknownPath(NoResourceFoundException exception) {
        log.warn("No operation serves the path: {}", exception.getResourcePath());
        return answer(HttpStatus.NOT_FOUND, ErrorResponse.resourceNotFound());
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ErrorResponse> handleUnknownMethod(HttpRequestMethodNotSupportedException exception) {
        log.warn("No operation serves the method: {}", exception.getMethod());
        // RFC 9110 requires a 405 to list in Allow the methods that the path serves.
        Set<HttpMethod> allowed = Optional.ofNullable(exception.getSupportedHttpMethods()).orElse(Set.of());
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
            .allow(allowed.toArray(HttpMethod[]::new))
            .contentType(MediaType.APPLICATION_JSON)
            .body(ErrorResponse.methodNotAllowed());
    }

    @ExceptionHandler({
        DataAccessResourceFailureException.class,
        CannotCreateTransactionException.class
    })
    ResponseEntity<ErrorResponse> handleDatabaseUnavailable(Exception exception) {
        log.error("Dependency unavailable: DATABASE_UNAVAILABLE", exception);
        return answer(HttpStatus.SERVICE_UNAVAILABLE, ErrorResponse.serviceUnavailable());
    }

    @ExceptionHandler(TransactionSystemException.class)
    ResponseEntity<ErrorResponse> handleTransactionFailure(TransactionSystemException exception) {
        if (lostDatabaseConnection(exception)) {
            return handleDatabaseUnavailable(exception);
        }
        return handleUnexpected(exception);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorResponse> handleUnexpected(Exception exception) {
        if (hasCallerLeft(exception)) {
            // Every page that closes its seat count stream ends here. Nothing failed, and nobody reads an answer.
            log.debug("Caller left before the response ended");
            return ResponseEntity.internalServerError().build();
        }
        log.error("Unexpected failure", exception);
        return answer(HttpStatus.INTERNAL_SERVER_ERROR, ErrorResponse.internal());
    }

    // Names the type itself: a caller that accepts only text/event-stream would otherwise get a 500 for every error.
    private static ResponseEntity<ErrorResponse> answer(HttpStatus status, ErrorResponse error) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(error);
    }

    // A caller that stopped reading ends in a timeout, of one write or of the whole seat count stream. No other timeout
    // arrives unwrapped, because this service calls nothing but its database.
    private static boolean hasCallerLeft(Exception exception) {
        return exception instanceof SocketTimeoutException
            || exception instanceof AsyncRequestTimeoutException
            || DisconnectedClientHelper.isClientDisconnectedException(exception);
    }

    // When a rollback fails, Spring keeps the statement's own error as the application exception, which is null
    // when no statement failed, as when only the commit does.
    private static boolean lostDatabaseConnection(TransactionSystemException exception) {
        return Stream.of(exception.getApplicationException(), exception)
            .flatMap(failure -> Stream.iterate(failure, Objects::nonNull, Throwable::getCause))
            .anyMatch(GlobalExceptionHandler::isConnectionLoss);
    }

    private static boolean isConnectionLoss(Throwable cause) {
        if (!(cause instanceof SQLException sqlException) || sqlException.getSQLState() == null) {
            return false;
        }
        String sqlState = sqlException.getSQLState();
        return sqlState.startsWith(CONNECTION_EXCEPTION_CLASS) || SERVER_GONE_STATES.contains(sqlState);
    }
}
